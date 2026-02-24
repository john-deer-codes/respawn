import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import fs from "fs";
import path from "path";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

/** Solana base-layer RPC (devnet or localnet) */
export const RPC_ENDPOINT =
  process.env.RPC_ENDPOINT ?? "https://api.devnet.solana.com";

/** WebSocket endpoint (derived from RPC if not set) */
export const WS_ENDPOINT =
  process.env.WS_ENDPOINT ??
  RPC_ENDPOINT.replace("https", "wss").replace("http", "ws");

/** MagicBlock ephemeral rollup RPC */
export const MAGICBLOCK_RPC =
  process.env.MAGICBLOCK_RPC ?? "https://devnet.magicblock.app";

/** MagicBlock ephemeral rollup WS */
export const MAGICBLOCK_WS =
  process.env.MAGICBLOCK_WS ?? "wss://devnet.magicblock.app";

// ---------------------------------------------------------------------------
// Program IDs
// ---------------------------------------------------------------------------

/** Anchor prediction/wager program */
export const PREDICTIONS_PROGRAM_ID = new PublicKey(
  process.env.PREDICTIONS_PROGRAM_ID ??
    "48BoYvaU8Qy78HpUaJmnJMmEwAPtDroh1MciWLdpY2ig"
);

/** BOLT World program */
export const WORLD_PROGRAM_ID = new PublicKey(
  process.env.WORLD_PROGRAM_ID ??
    "WorLD15A7CrDwLcLy4fRqtaTb9fbd8o8iqiEMUDse2n"
);

/** BOLT World instance ID (set after InitializeNewWorld) */
export const WORLD_INSTANCE_ID = process.env.WORLD_INSTANCE_ID ?? "0";

/** BOLT GameConfig component */
export const GAME_CONFIG_COMPONENT_ID = new PublicKey(
  process.env.GAME_CONFIG_COMPONENT_ID ??
    "9gUrZhL9RAg9pDbQAyNGvQ1S2wG4KBH5Ezk7jKuvzWxP"
);

/** BOLT GridState component */
export const GRID_STATE_COMPONENT_ID = new PublicKey(
  process.env.GRID_STATE_COMPONENT_ID ??
    "6jQ9kg1QNPnJtLk2mtvJ7epDK73XSmZxkCC6PTrzLu43"
);

/** BOLT PlayerState component */
export const PLAYER_STATE_COMPONENT_ID = new PublicKey(
  process.env.PLAYER_STATE_COMPONENT_ID ??
    "AYqBLushrT81JRaLT2w965aT9TBQmkEhWjQPLLKN6UKq"
);

/** BOLT end_game system */
export const END_GAME_SYSTEM_ID = new PublicKey(
  process.env.END_GAME_SYSTEM_ID ??
    "AWMriDEw4GykJLEpxTk92j9PLLYN7XRuxukLfBRDSz2Y"
);

// ---------------------------------------------------------------------------
// Polling intervals
// ---------------------------------------------------------------------------

/** How often (ms) to poll for active games that need timer enforcement */
export const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS ?? 5000);

/** How often (ms) to poll for finished games that need resolution */
export const RESOLVE_POLL_INTERVAL_MS = Number(
  process.env.RESOLVE_POLL_INTERVAL_MS ?? 5000
);

// ---------------------------------------------------------------------------
// Keypair
// ---------------------------------------------------------------------------

/**
 * Load the crank authority keypair from the path specified in
 * CRANK_KEYPAIR_PATH. Falls back to the default Solana CLI keypair.
 */
export function loadCrankKeypair(): Keypair {
  const keypairPath =
    process.env.CRANK_KEYPAIR_PATH ??
    path.join(
      process.env.HOME ?? "~",
      ".config",
      "solana",
      "id.json"
    );

  const resolved = path.resolve(keypairPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Crank keypair not found at ${resolved}`);
  }

  const raw = JSON.parse(fs.readFileSync(resolved, "utf-8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

// ---------------------------------------------------------------------------
// Connections & Provider
// ---------------------------------------------------------------------------

/** Base-layer connection (devnet / localnet) */
export function createBaseConnection(): Connection {
  return new Connection(RPC_ENDPOINT, {
    commitment: "confirmed",
    wsEndpoint: WS_ENDPOINT,
  });
}

/** MagicBlock ephemeral rollup connection */
export function createEphemeralConnection(): Connection {
  return new Connection(MAGICBLOCK_RPC, {
    commitment: "confirmed",
    wsEndpoint: MAGICBLOCK_WS,
  });
}

/** Build an AnchorProvider using the crank keypair */
export function createProvider(
  connection: Connection,
  keypair: Keypair
): AnchorProvider {
  const wallet = new Wallet(keypair);
  return new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
}

// ---------------------------------------------------------------------------
// Minimal IDL type for the predictions program
// ---------------------------------------------------------------------------

/**
 * Minimal IDL for the respawn_predictions program.
 * Only includes the instructions the crank needs to invoke.
 * In a real build you would import the generated IDL JSON.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PREDICTIONS_IDL: any = {
  address: PREDICTIONS_PROGRAM_ID.toBase58(),
  metadata: { name: "respawn_predictions", version: "0.1.0", spec: "0.1.0" },
  version: "0.1.0",
  name: "respawn_predictions",
  instructions: [
    {
      name: "resolveGame",
      accounts: [
        { name: "authority", isMut: true, isSigner: true },
        { name: "gameEntity", isMut: false, isSigner: false },
        { name: "creator", isMut: true, isSigner: false },
        { name: "opponent", isMut: true, isSigner: false },
        { name: "escrow", isMut: true, isSigner: false },
        { name: "pool", isMut: true, isSigner: false, isOptional: true },
        { name: "systemProgram", isMut: false, isSigner: false },
      ],
      args: [{ name: "gameWinner", type: "u8" }],
    },
  ],
  accounts: [
    {
      name: "GameEscrow",
      type: {
        kind: "struct",
        fields: [
          { name: "creator", type: "publicKey" },
          { name: "opponent", type: { option: "publicKey" } },
          { name: "wagerLamports", type: "u64" },
          { name: "gameEntity", type: "publicKey" },
          { name: "status", type: "u8" },
          { name: "winner", type: "u8" },
          { name: "bump", type: "u8" },
        ],
      },
    },
    {
      name: "PredictionPool",
      type: {
        kind: "struct",
        fields: [
          { name: "gameEntity", type: "publicKey" },
          { name: "totalStakedP1", type: "u64" },
          { name: "totalStakedP2", type: "u64" },
          { name: "numPredictions", type: "u32" },
          { name: "resolved", type: "bool" },
          { name: "winner", type: "u8" },
          { name: "bump", type: "u8" },
        ],
      },
    },
  ],
};
