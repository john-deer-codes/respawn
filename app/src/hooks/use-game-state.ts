"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection } from "@solana/wallet-adapter-react";
import { FindComponentPda } from "@magicblock-labs/bolt-sdk";
import type {
  GameState,
  GameStatus,
  GridState,
  CellOwner,
} from "@/lib/types";
import {
  GRID_SIZE,
  GRID_CELLS,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  GAME_CONFIG_COMPONENT_ID,
} from "@/lib/constants";

// ---------------------------------------------------------------------------
// Raw account data decoders
// ---------------------------------------------------------------------------

/**
 * Decode raw GridState account data.
 *
 * Expected layout (after 8-byte discriminator):
 *   cells: [u8; 64]  (each cell is 0, 1, or 2)
 */
function decodeGridState(data: Buffer): GridState {
  const DISCRIMINATOR_SIZE = 8;
  const grid: CellOwner[] = [];
  for (let i = 0; i < GRID_CELLS; i++) {
    const byte = data[DISCRIMINATOR_SIZE + i];
    grid.push((byte <= 2 ? byte : 0) as CellOwner);
  }
  return grid;
}

/**
 * Decode raw PlayerState account data.
 *
 * Rust struct (borsh-serialized after 8-byte discriminator):
 *   player1:      Option<Pubkey> (1 flag + 32 bytes)
 *   player2:      Option<Pubkey> (1 flag + 32 bytes)
 *   current_turn: u8
 *   p1_moves:     u8
 *   p2_moves:     u8
 */
interface PlayerStateRaw {
  player1: string | null;
  player2: string | null;
  currentTurn: 1 | 2;
  p1Moves: number;
  p2Moves: number;
}

function decodeOptionPubkey(data: Buffer, offset: number): { value: string | null; size: number } {
  const flag = data[offset];
  if (flag === 1) {
    const pk = new PublicKey(data.subarray(offset + 1, offset + 33)).toBase58();
    return { value: pk, size: 33 };
  }
  return { value: null, size: 1 };
}

function decodePlayerState(data: Buffer): PlayerStateRaw {
  const DISC = 8;
  let offset = DISC;

  const p1 = decodeOptionPubkey(data, offset);
  offset += p1.size;

  const p2 = decodeOptionPubkey(data, offset);
  offset += p2.size;

  const currentTurn = data[offset] as 1 | 2;
  const p1Moves = data[offset + 1];
  const p2Moves = data[offset + 2];

  return { player1: p1.value, player2: p2.value, currentTurn, p1Moves, p2Moves };
}

/**
 * Decode raw GameConfig account data.
 *
 * Rust struct (borsh-serialized after 8-byte discriminator):
 *   wager_lamports: u64 (8 bytes LE)
 *   time_limit:     u16 (2 bytes LE)
 *   start_time:     i64 (8 bytes LE)
 *   status:         u8
 *   winner:         u8  (0=none, 1=p1, 2=p2, 3=draw)
 *   escrow:         Option<Pubkey> (1 flag + 32 bytes)
 */
interface GameConfigRaw {
  wagerLamports: number;
  timeLimitSeconds: number;
  startedAt: number | null;
  status: GameStatus;
  winner: 1 | 2 | null;
}

const STATUS_MAP: Record<number, GameStatus> = {
  0: "waiting",
  1: "active",
  2: "finished",
  3: "expired",
};

function decodeGameConfig(data: Buffer): GameConfigRaw {
  const DISC = 8;

  const wagerLamports = Number(data.readBigUInt64LE(DISC));
  const timeLimitSeconds = data.readUInt16LE(DISC + 8);
  const startedAtRaw = Number(data.readBigInt64LE(DISC + 10));
  const statusByte = data[DISC + 18];
  const winnerByte = data[DISC + 19];
  const winner = winnerByte === 1 ? 1 : winnerByte === 2 ? 2 : null;

  return {
    wagerLamports,
    timeLimitSeconds,
    startedAt: startedAtRaw === 0 ? null : startedAtRaw,
    status: STATUS_MAP[statusByte] ?? "waiting",
    winner,
  };
}

// ---------------------------------------------------------------------------
// Derive component PDAs
// ---------------------------------------------------------------------------

function deriveComponentPdas(entityPda: PublicKey) {
  const gridStatePda = FindComponentPda({
    entity: entityPda,
    componentId: GRID_STATE_COMPONENT_ID,
  });
  const playerStatePda = FindComponentPda({
    entity: entityPda,
    componentId: PLAYER_STATE_COMPONENT_ID,
  });
  const gameConfigPda = FindComponentPda({
    entity: entityPda,
    componentId: GAME_CONFIG_COMPONENT_ID,
  });
  return { gridStatePda, playerStatePda, gameConfigPda };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

interface UseGameStateReturn {
  gameState: GameState | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * Subscribe to on-chain game state for a given game entity (identified by its
 * base58 PDA string). Derives the three BOLT component PDAs (GridState,
 * PlayerState, GameConfig) and sets up `connection.onAccountChange`
 * subscriptions for real-time updates.
 */
export function useGameState(gameId: string): UseGameStateReturn {
  const { connection } = useConnection();
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Keep latest decoded pieces in refs so subscription callbacks can
  // merge them without stale closure issues.
  const gridRef = useRef<GridState | null>(null);
  const playerRef = useRef<PlayerStateRaw | null>(null);
  const configRef = useRef<GameConfigRaw | null>(null);

  // Parse the gameId into a PublicKey
  const entityPda = (() => {
    try {
      return new PublicKey(gameId);
    } catch {
      return null;
    }
  })();

  // Merge the three raw components into a single GameState
  const mergeState = useCallback(() => {
    const grid = gridRef.current;
    const player = playerRef.current;
    const config = configRef.current;

    if (!grid || !player || !config) return;

    const p1Score = grid.filter((c) => c === 1).length;
    const p2Score = grid.filter((c) => c === 2).length;

    const merged: GameState = {
      gameId,
      player1: player.player1 ?? "",
      player2: player.player2,
      grid,
      currentTurn: player.currentTurn,
      turnCount: player.p1Moves + player.p2Moves,
      wagerLamports: config.wagerLamports,
      timeLimitSeconds: config.timeLimitSeconds,
      startedAt: config.startedAt,
      lastMoveAt: null,
      status: config.status,
      winner: config.winner,
      scores: {
        player1: p1Score,
        player2: p2Score,
      },
    };

    setGameState(merged);
    setLoading(false);
  }, [gameId]);

  // Fetch all three component accounts and subscribe to changes
  const fetchAndSubscribe = useCallback(() => {
    if (!entityPda) {
      setError("Invalid game ID");
      setLoading(false);
      return () => {};
    }

    setLoading(true);
    setError(null);

    const { gridStatePda, playerStatePda, gameConfigPda } =
      deriveComponentPdas(entityPda);

    const subscriptionIds: number[] = [];

    // Fetch initial data for a component and start subscription
    async function setupComponent<T>(
      pda: PublicKey,
      decoder: (data: Buffer) => T,
      ref: React.MutableRefObject<T | null>,
      label: string
    ) {
      try {
        // Initial fetch
        const info = await connection.getAccountInfo(pda);
        if (info?.data) {
          ref.current = decoder(info.data as Buffer);
        }

        // Subscribe
        const subId = connection.onAccountChange(
          pda,
          (accountInfo) => {
            try {
              ref.current = decoder(accountInfo.data as Buffer);
              mergeState();
            } catch (err) {
              console.error(
                `[useGameState] Failed to decode ${label} update:`,
                err
              );
            }
          },
          "processed"
        );
        subscriptionIds.push(subId);
      } catch (err) {
        console.error(
          `[useGameState] Failed to fetch ${label}:`,
          err
        );
      }
    }

    // Set up all three in parallel
    Promise.all([
      setupComponent(gridStatePda, decodeGridState, gridRef, "GridState"),
      setupComponent(
        playerStatePda,
        decodePlayerState,
        playerRef,
        "PlayerState"
      ),
      setupComponent(
        gameConfigPda,
        decodeGameConfig,
        configRef,
        "GameConfig"
      ),
    ])
      .then(() => {
        mergeState();
      })
      .catch((err) => {
        console.error("[useGameState] Setup failed:", err);
        setError("Failed to load game state");
        setLoading(false);
      });

    // Cleanup function
    return () => {
      for (const id of subscriptionIds) {
        connection.removeAccountChangeListener(id).catch(() => {
          // Ignore cleanup errors
        });
      }
    };
  }, [entityPda, connection, mergeState]);

  // Run on mount and when dependencies change
  useEffect(() => {
    const cleanup = fetchAndSubscribe();
    return cleanup;
  }, [fetchAndSubscribe]);

  // Manual refresh
  const refresh = useCallback(() => {
    gridRef.current = null;
    playerRef.current = null;
    configRef.current = null;
    setGameState(null);
    fetchAndSubscribe();
  }, [fetchAndSubscribe]);

  return { gameState, loading, error, refresh };
}
