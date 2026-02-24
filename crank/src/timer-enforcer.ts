import {
  Connection,
  Keypair,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import BN from "bn.js";
import { FindWorldPda, ApplySystem } from "@magicblock-labs/bolt-sdk";
import {
  END_GAME_SYSTEM_ID,
  GAME_CONFIG_COMPONENT_ID,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  WORLD_INSTANCE_ID,
  POLL_INTERVAL_MS,
} from "./config";
import { GameWatcher, TrackedGame, GAME_STATUS } from "./game-watcher";
import { PredictionResolver } from "./prediction-resolver";
import { log } from "./index";

// ---------------------------------------------------------------------------
// TimerEnforcer
// ---------------------------------------------------------------------------

/**
 * Periodically checks active games to see if their time limit has expired.
 * If so, calls the BOLT end_game system to finalize the game, then triggers
 * prediction resolution.
 */
export class TimerEnforcer {
  private connection: Connection;
  private crankKeypair: Keypair;
  private watcher: GameWatcher;
  private resolver: PredictionResolver;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private worldPda: PublicKey;

  /** Track which games we have already tried to end */
  private endingGames: Set<string> = new Set();

  constructor(
    connection: Connection,
    crankKeypair: Keypair,
    watcher: GameWatcher,
    resolver: PredictionResolver
  ) {
    this.connection = connection;
    this.crankKeypair = crankKeypair;
    this.watcher = watcher;
    this.resolver = resolver;
    this.worldPda = FindWorldPda({
      worldId: new BN(parseInt(WORLD_INSTANCE_ID, 10)),
    });
  }

  /** Start the timer enforcement loop */
  start(): void {
    log("TimerEnforcer started");
    log(`  World PDA: ${this.worldPda.toBase58()}`);

    this.pollTimer = setInterval(() => {
      this.checkExpiredGames().catch((err) =>
        log(`[Timer] Poll error: ${err.message}`)
      );
    }, POLL_INTERVAL_MS);
  }

  /** Stop the timer enforcement loop */
  stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    log("TimerEnforcer stopped");
  }

  // -----------------------------------------------------------------------
  // Core loop
  // -----------------------------------------------------------------------

  private async checkExpiredGames(): Promise<void> {
    const activeGames = this.watcher.getActiveGames();
    const now = Math.floor(Date.now() / 1000);

    for (const game of activeGames) {
      const key = game.configPubkey.toBase58();

      // Skip if already processing
      if (this.endingGames.has(key)) continue;

      const startTime = Number(game.config.startTime);
      const timeLimit = game.config.timeLimit;

      // Skip games with no start time (haven't truly started)
      if (startTime === 0) continue;

      const elapsed = now - startTime;
      if (elapsed >= timeLimit) {
        log(
          `[Timer] Game ${key} expired! elapsed=${elapsed}s limit=${timeLimit}s`
        );
        this.endingGames.add(key);

        this.endGame(game)
          .then((success) => {
            if (!success) {
              // Allow retry on next poll
              this.endingGames.delete(key);
            }
          })
          .catch((err) => {
            log(`[Timer] Failed to end game ${key}: ${err.message}`);
            this.endingGames.delete(key);
          });
      }
    }
  }

  // -----------------------------------------------------------------------
  // End game via BOLT ApplySystem
  // -----------------------------------------------------------------------

  /**
   * Call the BOLT end_game system to finalize a timed-out game.
   *
   * Uses ApplySystem from bolt-sdk to build the instruction properly,
   * matching the same pattern the frontend uses. The end_game system
   * reads GridState, PlayerState, and GameConfig components to determine
   * the winner by territory count.
   */
  private async endGame(game: TrackedGame): Promise<boolean> {
    const gameKey = game.configPubkey.toBase58();
    log(`[Timer] Calling end_game system for ${gameKey}`);

    try {
      const endIx = await ApplySystem({
        authority: this.crankKeypair.publicKey,
        systemId: END_GAME_SYSTEM_ID,
        world: this.worldPda,
        entities: [
          {
            entity: game.entityPubkey,
            components: [
              { componentId: GRID_STATE_COMPONENT_ID },
              { componentId: PLAYER_STATE_COMPONENT_ID },
              { componentId: GAME_CONFIG_COMPONENT_ID },
            ],
          },
        ],
      });

      log(`[Timer] end_game instruction built, sending tx...`);

      const { blockhash, lastValidBlockHeight } =
        await this.connection.getLatestBlockhash("confirmed");

      const messageV0 = new TransactionMessage({
        payerKey: this.crankKeypair.publicKey,
        recentBlockhash: blockhash,
        instructions: [endIx.instruction],
      }).compileToV0Message();

      const tx = new VersionedTransaction(messageV0);
      tx.sign([this.crankKeypair]);

      const sig = await this.connection.sendTransaction(tx, {
        skipPreflight: false,
        preflightCommitment: "confirmed",
      });

      log(`[Timer] end_game tx sent: ${sig}`);

      const confirmation = await this.connection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        "confirmed"
      );

      if (confirmation.value.err) {
        log(
          `[Timer] end_game tx FAILED: ${JSON.stringify(
            confirmation.value.err
          )}`
        );
        return false;
      }

      log(`[Timer] end_game succeeded for ${gameKey}`);

      // After ending the game, trigger prediction resolution.
      // Give the watcher time to pick up the new status, then resolve.
      setTimeout(async () => {
        try {
          const updatedGames = this.watcher.getTrackedGames();
          const updated = updatedGames.find(
            (g) => g.configPubkey.toBase58() === gameKey
          );

          if (updated && updated.config.status === GAME_STATUS.FINISHED) {
            log(`[Timer] Triggering resolution for ended game ${gameKey}`);
            await this.resolver.resolveGame(updated);
          } else {
            log(
              `[Timer] Game ${gameKey} not yet marked as finished after end_game call`
            );
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          log(
            `[Timer] Post-end resolution failed for ${gameKey}: ${message}`
          );
        }
      }, 3000);

      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      log(`[Timer] end_game error for ${gameKey}: ${message}`);

      // If the game was already finished by another means, that's fine
      if (
        message.includes("GameNotActive") ||
        message.includes("AlreadyFinished")
      ) {
        log(`[Timer] Game ${gameKey} already ended -- will resolve via watcher`);
        return true;
      }

      return false;
    }
  }
}
