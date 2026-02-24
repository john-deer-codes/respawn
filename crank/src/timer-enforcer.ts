import {
  Connection,
  Keypair,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  END_GAME_SYSTEM_ID,
  GAME_CONFIG_COMPONENT_ID,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  WORLD_PROGRAM_ID,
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
  }

  /** Start the timer enforcement loop */
  start(): void {
    log("TimerEnforcer started");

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
  // End game via BOLT system
  // -----------------------------------------------------------------------

  /**
   * Call the BOLT end_game system to finalize a timed-out game.
   *
   * BOLT systems are invoked through the World program's `execute` instruction.
   * The system reads GameConfig, GridState, PlayerState components and sets
   * the winner based on territory count.
   *
   * For a hackathon demo, we build the instruction manually since we don't
   * have a generated BOLT TypeScript client. In production you would use
   * the @magicblock-labs/bolt-sdk.
   */
  private async endGame(game: TrackedGame): Promise<boolean> {
    const gameKey = game.configPubkey.toBase58();
    log(`[Timer] Calling end_game system for ${gameKey}`);

    try {
      // Build a minimal end_game instruction.
      // The BOLT World program routes the `execute` call to the end_game system.
      //
      // Account layout for a BOLT system `execute`:
      //   0: authority (signer, mut)  -- who pays
      //   1: World program
      //   2: end_game system program
      //   3: GameConfig component account (mut)
      //   4: GridState component account (mut)
      //   5: PlayerState component account (mut)
      //
      // In practice, the exact account ordering depends on the BOLT SDK.
      // For the hackathon we construct a CPI-style instruction to the
      // end_game system directly, since it's a standalone program that
      // accepts the component accounts.

      // We need to derive the component PDAs for this entity.
      // BOLT components are PDAs of: [component_program, entity_pubkey]
      // But the entity pubkey itself IS the game config component account
      // in our tracked data. The actual entity is derived differently.
      //
      // For the hackathon demo, we send the instruction directly to the
      // end_game system program. BOLT systems accept an `execute` instruction
      // with component accounts as remaining accounts.

      const instruction = new TransactionInstruction({
        programId: END_GAME_SYSTEM_ID,
        keys: [
          // The system needs a signer/authority
          {
            pubkey: this.crankKeypair.publicKey,
            isSigner: true,
            isWritable: true,
          },
          // Component accounts (all writable since the system modifies them)
          {
            pubkey: game.configPubkey,
            isSigner: false,
            isWritable: true,
          },
          // GridState and PlayerState are sibling component PDAs on the same entity.
          // For the demo, we derive them by convention.
          // In a real BOLT setup, you'd look these up via the World program.
        ],
        data: Buffer.from([]), // end_game expects empty args
      });

      // For a more complete implementation, you would also include the
      // GridState and PlayerState PDAs. Since we may not have the exact
      // entity key to derive them, we log a warning and attempt the call.
      log(
        `[Timer] Note: end_game instruction built with minimal accounts. ` +
          `Full BOLT SDK integration would derive all component PDAs.`
      );

      const { blockhash, lastValidBlockHeight } =
        await this.connection.getLatestBlockhash("confirmed");

      const messageV0 = new TransactionMessage({
        payerKey: this.crankKeypair.publicKey,
        recentBlockhash: blockhash,
        instructions: [instruction],
      }).compileToV0Message();

      const tx = new VersionedTransaction(messageV0);
      tx.sign([this.crankKeypair]);

      const sig = await this.connection.sendTransaction(tx, {
        skipPreflight: true, // BOLT system may have custom validation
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
      // We need to wait for the game watcher to pick up the new status.
      // Give it a moment then resolve.
      setTimeout(async () => {
        try {
          // Re-fetch game state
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
        } catch (err: any) {
          log(
            `[Timer] Post-end resolution failed for ${gameKey}: ${err.message}`
          );
        }
      }, 3000);

      return true;
    } catch (err: any) {
      log(`[Timer] end_game error for ${gameKey}: ${err.message}`);

      // If the game was already finished by another means, that's fine
      if (
        err.message.includes("GameNotActive") ||
        err.message.includes("AlreadyFinished")
      ) {
        log(`[Timer] Game ${gameKey} already ended -- will resolve via watcher`);
        return true;
      }

      return false;
    }
  }
}
