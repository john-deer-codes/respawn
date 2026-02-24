import { PublicKey } from "@solana/web3.js";

// ---------------------------------------------------------------------------
// RPC / Network
// ---------------------------------------------------------------------------
export const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_RPC_ENDPOINT ?? "http://localhost:8899";
export const WS_ENDPOINT =
  process.env.NEXT_PUBLIC_WS_ENDPOINT ?? "ws://localhost:8900";

// MagicBlock ephemeral rollup endpoint
export const MAGICBLOCK_RPC =
  process.env.NEXT_PUBLIC_MAGICBLOCK_RPC ?? "https://devnet.magicblock.app";
export const MAGICBLOCK_WS =
  process.env.NEXT_PUBLIC_MAGICBLOCK_WS ?? "wss://devnet.magicblock.app";

// ---------------------------------------------------------------------------
// Program IDs — ALL program IDs live here. Update after `bolt build` / `anchor build`.
// Use env vars (NEXT_PUBLIC_*) to override without code changes.
// ---------------------------------------------------------------------------

// BOLT World program (MagicBlock standard)
export const WORLD_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_WORLD_PROGRAM_ID ??
    "WorLD15A7CrDwLcLy4fRqtaTb9fbd8o8iqiEMUDse2n"
);

// BOLT World instance ID (set after InitializeNewWorld)
export const WORLD_INSTANCE_ID =
  process.env.NEXT_PUBLIC_WORLD_INSTANCE_ID ?? "0";

// -- Anchor Prediction/Wager Program --
export const PREDICTION_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PREDICTION_PROGRAM_ID ??
    "48BoYvaU8Qy78HpUaJmnJMmEwAPtDroh1MciWLdpY2ig"
);

// -- BOLT Component Program IDs (set after bolt build) --
export const GRID_STATE_COMPONENT_ID = new PublicKey(
  process.env.NEXT_PUBLIC_GRID_STATE_ID ??
    "6jQ9kg1QNPnJtLk2mtvJ7epDK73XSmZxkCC6PTrzLu43"
);

export const PLAYER_STATE_COMPONENT_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PLAYER_STATE_ID ??
    "AYqBLushrT81JRaLT2w965aT9TBQmkEhWjQPLLKN6UKq"
);

export const GAME_CONFIG_COMPONENT_ID = new PublicKey(
  process.env.NEXT_PUBLIC_GAME_CONFIG_ID ??
    "9gUrZhL9RAg9pDbQAyNGvQ1S2wG4KBH5Ezk7jKuvzWxP"
);

// -- BOLT System Program IDs --
export const INIT_GAME_SYSTEM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_INIT_GAME_SYSTEM_ID ??
    "8d5yvhrPF7X4wxgNvjLC7jhtX41dAsrN1GZVGMbpcuNc"
);

export const JOIN_GAME_SYSTEM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_JOIN_GAME_SYSTEM_ID ??
    "CcTekApWR1ctP6osmu2TNCSfg1FV9fKDVzzs3tgVUdHu"
);

export const CLAIM_CELL_SYSTEM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_CLAIM_CELL_SYSTEM_ID ??
    "Hxuh6UjBqnSpdGK74bf4MUjpaS8RRdd5XiMGGEhikKuc"
);

export const END_GAME_SYSTEM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_END_GAME_SYSTEM_ID ??
    "AWMriDEw4GykJLEpxTk92j9PLLYN7XRuxukLfBRDSz2Y"
);

// -- PDA Seeds (must match Rust program) --
export const ESCROW_SEED = "escrow";
export const PREDICTION_POOL_SEED = "prediction_pool";
export const PREDICTION_SEED = "prediction";

// ---------------------------------------------------------------------------
// Game Constants
// ---------------------------------------------------------------------------
export const GRID_SIZE = 8;
export const GRID_CELLS = GRID_SIZE * GRID_SIZE;

export const TIME_LIMITS = [
  { label: "1 min", value: 60 },
  { label: "2 min", value: 120 },
  { label: "5 min", value: 300 },
] as const;

export const MIN_WAGER_SOL = 0.01;
export const MAX_WAGER_SOL = 10;

// ---------------------------------------------------------------------------
// Blinks / Actions
// ---------------------------------------------------------------------------
export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const ACTIONS_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
};
