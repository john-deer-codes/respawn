import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  PREDICTIONS_PROGRAM_ID,
  PREDICTIONS_IDL,
  createProvider,
} from "./config";
import { TrackedGame } from "./game-watcher";
import { log } from "./index";

// ---------------------------------------------------------------------------
// Seed prefixes (must match the Rust program)
// ---------------------------------------------------------------------------

const ESCROW_SEED = Buffer.from("escrow");
const POOL_SEED = Buffer.from("prediction_pool");

// ---------------------------------------------------------------------------
// PredictionResolver
// ---------------------------------------------------------------------------

export class PredictionResolver {
  private connection: Connection;
  private crankKeypair: Keypair;
  private provider: AnchorProvider;
  private program: Program;

  /** Track which games we have already resolved to avoid double-sends */
  private resolvedGames: Set<string> = new Set();

  constructor(connection: Connection, crankKeypair: Keypair) {
    this.connection = connection;
    this.crankKeypair = crankKeypair;
    this.provider = createProvider(connection, crankKeypair);
    this.program = new Program(
      PREDICTIONS_IDL,
      PREDICTIONS_PROGRAM_ID,
      this.provider
    );
  }

  /**
   * Resolve a finished game: call resolve_game on the predictions program.
   *
   * This settles the escrow (wager payouts) and marks the prediction pool
   * as resolved so winners can claim their share.
   */
  async resolveGame(game: TrackedGame): Promise<boolean> {
    const gameKey = game.configPubkey.toBase58();

    if (this.resolvedGames.has(gameKey)) {
      log(`[Resolver] Already resolved ${gameKey}, skipping`);
      return true;
    }

    const winner = game.config.winner;
    if (winner === 0) {
      log(`[Resolver] Game ${gameKey} has no winner set, skipping`);
      return false;
    }

    log(`[Resolver] Resolving game ${gameKey} with winner=${winner}`);

    try {
      // Derive escrow PDA
      const [escrowPda] = PublicKey.findProgramAddressSync(
        [ESCROW_SEED, game.entityPubkey.toBuffer()],
        PREDICTIONS_PROGRAM_ID
      );

      // Fetch escrow to get creator + opponent
      const escrowInfo = await this.connection.getAccountInfo(escrowPda);
      if (!escrowInfo) {
        log(`[Resolver] Escrow not found for ${gameKey} -- no wager to settle`);
        this.resolvedGames.add(gameKey);
        return true;
      }

      const escrowData = this.parseEscrow(escrowInfo.data);

      // Check escrow is in MATCHED state (status == 1)
      if (escrowData.status !== 1) {
        log(
          `[Resolver] Escrow status=${escrowData.status}, not MATCHED -- skipping`
        );
        this.resolvedGames.add(gameKey);
        return true;
      }

      // Derive pool PDA (may not exist)
      const [poolPda] = PublicKey.findProgramAddressSync(
        [POOL_SEED, game.entityPubkey.toBuffer()],
        PREDICTIONS_PROGRAM_ID
      );

      const poolInfo = await this.connection.getAccountInfo(poolPda);

      // Build accounts for resolve_game instruction
      const accounts: Record<string, PublicKey> = {
        authority: this.crankKeypair.publicKey,
        gameEntity: game.entityPubkey,
        creator: escrowData.creator,
        opponent: escrowData.opponent ?? this.crankKeypair.publicKey,
        escrow: escrowPda,
        systemProgram: SystemProgram.programId,
      };

      // Only pass pool if it exists on chain
      if (poolInfo) {
        accounts.pool = poolPda;
      }

      log(`[Resolver] Sending resolve_game tx...`);
      log(`  Escrow:   ${escrowPda.toBase58()}`);
      log(`  Creator:  ${escrowData.creator.toBase58()}`);
      log(`  Opponent: ${(escrowData.opponent ?? this.crankKeypair.publicKey).toBase58()}`);
      log(`  Pool:     ${poolInfo ? poolPda.toBase58() : "none"}`);
      log(`  Winner:   ${winner}`);

      const tx = await this.program.methods
        .resolveGame(winner)
        .accounts(accounts)
        .transaction();

      // Get recent blockhash and send
      const { blockhash, lastValidBlockHeight } =
        await this.connection.getLatestBlockhash("confirmed");

      tx.recentBlockhash = blockhash;
      tx.feePayer = this.crankKeypair.publicKey;

      const messageV0 = new TransactionMessage({
        payerKey: this.crankKeypair.publicKey,
        recentBlockhash: blockhash,
        instructions: tx.instructions,
      }).compileToV0Message();

      const versionedTx = new VersionedTransaction(messageV0);
      versionedTx.sign([this.crankKeypair]);

      const sig = await this.connection.sendTransaction(versionedTx, {
        skipPreflight: false,
        preflightCommitment: "confirmed",
      });

      log(`[Resolver] resolve_game sent: ${sig}`);

      // Wait for confirmation
      const confirmation = await this.connection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        "confirmed"
      );

      if (confirmation.value.err) {
        log(
          `[Resolver] resolve_game FAILED: ${JSON.stringify(
            confirmation.value.err
          )}`
        );
        return false;
      }

      log(`[Resolver] Game ${gameKey} resolved successfully`);
      this.resolvedGames.add(gameKey);
      return true;
    } catch (err: any) {
      log(`[Resolver] Error resolving ${gameKey}: ${err.message}`);

      // If the error indicates already resolved, mark it
      if (
        err.message.includes("EscrowNotMatched") ||
        err.message.includes("already been processed")
      ) {
        log(`[Resolver] Marking ${gameKey} as resolved (already settled)`);
        this.resolvedGames.add(gameKey);
        return true;
      }

      return false;
    }
  }

  /**
   * Parse a GameEscrow account buffer.
   * Layout (after 8-byte Anchor discriminator):
   *   creator:        Pubkey   (32)
   *   opponent:       Option<Pubkey> (1 + 32)
   *   wager_lamports: u64     (8)
   *   game_entity:    Pubkey  (32)
   *   status:         u8      (1)
   *   winner:         u8      (1)
   *   bump:           u8      (1)
   */
  private parseEscrow(data: Buffer): {
    creator: PublicKey;
    opponent: PublicKey | null;
    wagerLamports: bigint;
    gameEntity: PublicKey;
    status: number;
    winner: number;
  } {
    let offset = 8; // skip discriminator

    const creator = new PublicKey(data.subarray(offset, offset + 32));
    offset += 32;

    const hasOpponent = data.readUInt8(offset) === 1;
    offset += 1;
    let opponent: PublicKey | null = null;
    if (hasOpponent) {
      opponent = new PublicKey(data.subarray(offset, offset + 32));
    }
    offset += 32;

    const wagerLamports = data.readBigUInt64LE(offset);
    offset += 8;

    const gameEntity = new PublicKey(data.subarray(offset, offset + 32));
    offset += 32;

    const status = data.readUInt8(offset);
    offset += 1;

    const winner = data.readUInt8(offset);

    return { creator, opponent, wagerLamports, gameEntity, status, winner };
  }

  /** Check if a game has already been resolved by this crank instance */
  isResolved(gameKey: string): boolean {
    return this.resolvedGames.has(gameKey);
  }
}
