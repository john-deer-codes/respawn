import { Connection, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { AnchorProvider, Program, BN, Idl } from "@coral-xyz/anchor";
import IDL_JSON from "./idl/respawn_predictions.json";
import {
  PREDICTION_PROGRAM_ID,
  ESCROW_SEED,
  PREDICTION_POOL_SEED,
  PREDICTION_SEED,
  RPC_ENDPOINT,
} from "./constants";

/**
 * Create a read-only Anchor Program instance (no wallet needed).
 * Used server-side in API routes to build unsigned transactions.
 */
export function getProgram(connection?: Connection): Program {
  const conn = connection ?? new Connection(RPC_ENDPOINT, "confirmed");

  // Dummy wallet for read-only / instruction building (no signing)
  const dummyWallet = {
    publicKey: PublicKey.default,
    signTransaction: async <T>(tx: T) => tx,
    signAllTransactions: async <T>(txs: T[]) => txs,
  };

  const provider = new AnchorProvider(conn, dummyWallet as never, {
    commitment: "confirmed",
  });

  return new Program(IDL_JSON as unknown as Idl, provider);
}

/**
 * Derive the escrow PDA for a given game entity.
 */
export function deriveEscrowPda(gameEntity: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(ESCROW_SEED), gameEntity.toBuffer()],
    PREDICTION_PROGRAM_ID,
  );
}

/**
 * Derive the prediction pool PDA for a given game entity.
 */
export function derivePoolPda(gameEntity: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(PREDICTION_POOL_SEED), gameEntity.toBuffer()],
    PREDICTION_PROGRAM_ID,
  );
}

/**
 * Derive the prediction PDA for a predictor on a pool.
 * Seeds: ["prediction", pool_pda, predictor] (matches Rust `Prediction::SEED_PREFIX`).
 */
export function derivePredictionPda(
  poolPda: PublicKey,
  predictor: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(PREDICTION_SEED), poolPda.toBuffer(), predictor.toBuffer()],
    PREDICTION_PROGRAM_ID,
  );
}

/**
 * Build the create_game_escrow instruction.
 */
export async function buildCreateEscrowIx(
  creator: PublicKey,
  gameEntity: PublicKey,
  wagerLamports: number,
): Promise<TransactionInstruction> {
  const program = getProgram();
  const [escrowPda] = deriveEscrowPda(gameEntity);

  return await program.methods
    .createGameEscrow(new BN(wagerLamports))
    .accounts({
      creator,
      gameEntity,
      escrow: escrowPda,
      systemProgram: PublicKey.default,
    })
    .instruction();
}

/**
 * Build the match_wager instruction.
 */
export async function buildMatchWagerIx(
  opponent: PublicKey,
  gameEntity: PublicKey,
): Promise<TransactionInstruction> {
  const program = getProgram();
  const [escrowPda] = deriveEscrowPda(gameEntity);

  return await program.methods
    .matchWager()
    .accounts({
      opponent,
      gameEntity,
      escrow: escrowPda,
      systemProgram: PublicKey.default,
    })
    .instruction();
}

/**
 * Build the create_prediction_pool instruction.
 * Creates the pari-mutuel pool so spectators can place predictions.
 */
export async function buildCreatePoolIx(
  payer: PublicKey,
  gameEntity: PublicKey,
): Promise<TransactionInstruction> {
  const program = getProgram();
  const [poolPda] = derivePoolPda(gameEntity);

  return await program.methods
    .createPredictionPool()
    .accounts({
      payer,
      gameEntity,
      pool: poolPda,
      systemProgram: PublicKey.default,
    })
    .instruction();
}

/**
 * Build the place_prediction instruction.
 * Prediction PDA seeds: ["prediction", pool_pda, predictor].
 */
export async function buildPlacePredictionIx(
  predictor: PublicKey,
  gameEntity: PublicKey,
  predictedWinner: number,
  amount: number,
): Promise<TransactionInstruction> {
  const program = getProgram();
  const [poolPda] = derivePoolPda(gameEntity);
  const [predictionPda] = derivePredictionPda(poolPda, predictor);

  return await program.methods
    .placePrediction(predictedWinner, new BN(amount))
    .accounts({
      predictor,
      pool: poolPda,
      prediction: predictionPda,
      systemProgram: PublicKey.default,
    })
    .instruction();
}

/**
 * Fetch escrow account data for a game.
 */
export async function fetchEscrow(gameEntity: PublicKey) {
  const program = getProgram();
  const [escrowPda] = deriveEscrowPda(gameEntity);

  try {
    // Use dynamic account access since IDL types are untyped
    const accounts = program.account as Record<string, { fetch: (pda: PublicKey) => Promise<Record<string, unknown>> }>;
    return await accounts["gameEscrow"].fetch(escrowPda);
  } catch {
    return null;
  }
}

/**
 * Fetch prediction pool data for a game.
 */
export async function fetchPool(gameEntity: PublicKey) {
  const program = getProgram();
  const [poolPda] = derivePoolPda(gameEntity);

  try {
    const accounts = program.account as Record<string, { fetch: (pda: PublicKey) => Promise<Record<string, unknown>> }>;
    return await accounts["predictionPool"].fetch(poolPda);
  } catch {
    return null;
  }
}
