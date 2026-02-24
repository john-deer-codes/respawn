"use client";

import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import {
  FindWorldPda,
  FindEntityPda,
  FindComponentPda,
} from "@magicblock-labs/bolt-sdk";
import type { GameListItem, GameStatus } from "@/lib/types";
import {
  WORLD_INSTANCE_ID,
  WORLD_PROGRAM_ID,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  GAME_CONFIG_COMPONENT_ID,
  GRID_CELLS,
} from "@/lib/constants";

/** Max entity IDs to scan per fetch cycle */
const MAX_ENTITIES_SCAN = 100;

/** Auto-refresh interval (ms) */
const POLL_INTERVAL = 15_000;

// ---------------------------------------------------------------------------
// Account decoders (duplicated from use-game-state for isolation)
// ---------------------------------------------------------------------------

const STATUS_MAP: Record<number, GameStatus> = {
  0: "waiting",
  1: "active",
  2: "finished",
  3: "expired",
};

interface GameConfigDecoded {
  wagerLamports: number;
  timeLimitSeconds: number;
  startedAt: number | null;
  status: GameStatus;
  winner: number;
}

function decodeGameConfig(data: Buffer): GameConfigDecoded {
  const DISC = 8;
  const wagerLamports = Number(data.readBigUInt64LE(DISC));
  const timeLimitSeconds = data.readUInt16LE(DISC + 8);
  const startedAtRaw = Number(data.readBigInt64LE(DISC + 10));
  const statusByte = data[DISC + 18];
  const winner = data[DISC + 19];

  return {
    wagerLamports,
    timeLimitSeconds,
    startedAt: startedAtRaw === 0 ? null : startedAtRaw,
    status: STATUS_MAP[statusByte] ?? "waiting",
    winner,
  };
}

function decodeOptionPubkey(
  data: Buffer,
  offset: number
): { value: string | null; size: number } {
  const flag = data[offset];
  if (flag === 1) {
    const pk = new PublicKey(
      data.subarray(offset + 1, offset + 33)
    ).toBase58();
    return { value: pk, size: 33 };
  }
  return { value: null, size: 1 };
}

interface PlayerStateDecoded {
  player1: string | null;
  player2: string | null;
}

function decodePlayerState(data: Buffer): PlayerStateDecoded {
  const DISC = 8;
  let offset = DISC;
  const p1 = decodeOptionPubkey(data, offset);
  offset += p1.size;
  const p2 = decodeOptionPubkey(data, offset);
  return { player1: p1.value, player2: p2.value };
}

function decodeGridScores(data: Buffer): { player1: number; player2: number } {
  const DISC = 8;
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < GRID_CELLS; i++) {
    const cell = data[DISC + i];
    if (cell === 1) p1++;
    else if (cell === 2) p2++;
  }
  return { player1: p1, player2: p2 };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

interface UseGameListReturn {
  games: GameListItem[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useGameList(): UseGameListReturn {
  const { connection } = useConnection();
  const [games, setGames] = useState<GameListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchGames = useCallback(async () => {
    try {
      const worldId = new BN(parseInt(WORLD_INSTANCE_ID, 10));
      const worldPda = FindWorldPda({ worldId });

      // Read entity count from World account
      // World layout: 8-byte discriminator, u64 id, u64 entities
      const worldInfo = await connection.getAccountInfo(worldPda);
      if (!worldInfo?.data) {
        setGames([]);
        setLoading(false);
        return;
      }

      const entityCount = Number(
        (worldInfo.data as Buffer).readBigUInt64LE(16)
      );
      const scanCount = Math.min(entityCount, MAX_ENTITIES_SCAN);

      if (scanCount === 0) {
        setGames([]);
        setLoading(false);
        return;
      }

      // Derive entity PDAs and component PDAs for batch fetch
      const entityPdas: PublicKey[] = [];
      const configPdas: PublicKey[] = [];
      const playerPdas: PublicKey[] = [];
      const gridPdas: PublicKey[] = [];

      for (let i = 0; i < scanCount; i++) {
        const entityPda = FindEntityPda({
          worldId,
          entityId: new BN(i),
          programId: WORLD_PROGRAM_ID,
        });
        entityPdas.push(entityPda);
        configPdas.push(
          FindComponentPda({
            entity: entityPda,
            componentId: GAME_CONFIG_COMPONENT_ID,
          })
        );
        playerPdas.push(
          FindComponentPda({
            entity: entityPda,
            componentId: PLAYER_STATE_COMPONENT_ID,
          })
        );
        gridPdas.push(
          FindComponentPda({
            entity: entityPda,
            componentId: GRID_STATE_COMPONENT_ID,
          })
        );
      }

      // Batch fetch all component accounts (3 RPC calls)
      const [configAccounts, playerAccounts, gridAccounts] = await Promise.all([
        connection.getMultipleAccountsInfo(configPdas),
        connection.getMultipleAccountsInfo(playerPdas),
        connection.getMultipleAccountsInfo(gridPdas),
      ]);

      // Build game list items
      const items: GameListItem[] = [];

      for (let i = 0; i < scanCount; i++) {
        const configInfo = configAccounts[i];
        if (!configInfo?.data) continue; // Not a game entity

        try {
          const config = decodeGameConfig(configInfo.data as Buffer);

          let player1 = "";
          let player2: string | null = null;
          const playerInfo = playerAccounts[i];
          if (playerInfo?.data) {
            const ps = decodePlayerState(playerInfo.data as Buffer);
            player1 = ps.player1 ?? "";
            player2 = ps.player2;
          }

          let scores = { player1: 0, player2: 0 };
          const gridInfo = gridAccounts[i];
          if (gridInfo?.data) {
            scores = decodeGridScores(gridInfo.data as Buffer);
          }

          items.push({
            gameId: entityPdas[i].toBase58(),
            player1,
            player2,
            wagerLamports: config.wagerLamports,
            timeLimitSeconds: config.timeLimitSeconds,
            status: config.status,
            scores,
            createdAt: config.startedAt ?? 0,
          });
        } catch {
          // Skip entities that don't decode as valid games
        }
      }

      // Sort: waiting first, then active, then finished — newest first within
      // each group (using array index as a proxy for creation order since
      // entity IDs are sequential; reverse so newest appear first).
      items.sort((a, b) => {
        const order: Record<GameStatus, number> = {
          waiting: 0,
          active: 1,
          finished: 2,
          expired: 3,
        };
        const statusDiff = order[a.status] - order[b.status];
        if (statusDiff !== 0) return statusDiff;
        // Within same status, newer games first (higher createdAt or later index)
        return b.createdAt - a.createdAt;
      });

      setGames(items);
      setError(null);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to fetch games";
      console.error("[useGameList] Error:", err);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [connection]);

  useEffect(() => {
    fetchGames();
    const interval = setInterval(() => {
      fetchGames();
    }, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchGames]);

  return { games, loading, error, refresh: fetchGames };
}
