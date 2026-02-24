"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection } from "@solana/wallet-adapter-react";
import type {
  PredictionPool,
  PredictionOdds,
  PredictionSide,
} from "@/lib/types";
import {
  PREDICTION_PROGRAM_ID,
  PREDICTION_POOL_SEED,
} from "@/lib/constants";

/** Minimum odds floor to prevent division by zero / absurd ratios. */
const MIN_ODDS = 1.01;

// ---------------------------------------------------------------------------
// Decoder
// ---------------------------------------------------------------------------

/**
 * Decode raw PredictionPool account data.
 *
 * Expected layout (after 8-byte discriminator):
 *   game_id:               Pubkey (32 bytes)
 *   total_staked_player1:  u64 (LE)
 *   total_staked_player2:  u64 (LE)
 *   predictor_count:       u32 (LE)
 *   resolved:              bool (u8)
 *   winning_side:          u8 (0 = none, 1 = p1, 2 = p2)
 */
function decodePredictionPool(
  data: Buffer,
  gameId: string
): PredictionPool {
  const DISC = 8;

  // Skip game_id pubkey (32 bytes) -- we already know it
  const totalStakedPlayer1 = Number(data.readBigUInt64LE(DISC + 32));
  const totalStakedPlayer2 = Number(data.readBigUInt64LE(DISC + 40));
  const predictorCount = data.readUInt32LE(DISC + 48);
  const resolved = data[DISC + 52] !== 0;
  const winningSideByte = data[DISC + 53];
  const winningSide: PredictionSide | null =
    winningSideByte === 1 ? 1 : winningSideByte === 2 ? 2 : null;

  return {
    gameId,
    totalStakedPlayer1,
    totalStakedPlayer2,
    predictorCount,
    resolved,
    winningSide,
  };
}

// ---------------------------------------------------------------------------
// Odds Calculation
// ---------------------------------------------------------------------------

/**
 * Calculate implied odds from staked amounts in a pari-mutuel pool.
 *
 * odds = totalPool / stakeOnSide  (decimal odds, e.g., 1.5 = +50%)
 * percentage = stakeOnSide / totalPool * 100
 */
function calculateOdds(pool: PredictionPool): PredictionOdds {
  const total = pool.totalStakedPlayer1 + pool.totalStakedPlayer2;

  if (total === 0) {
    return {
      player1Odds: MIN_ODDS,
      player2Odds: MIN_ODDS,
      player1Percentage: 50,
      player2Percentage: 50,
    };
  }

  const player1Odds =
    pool.totalStakedPlayer1 > 0
      ? Math.max(total / pool.totalStakedPlayer1, MIN_ODDS)
      : MIN_ODDS;

  const player2Odds =
    pool.totalStakedPlayer2 > 0
      ? Math.max(total / pool.totalStakedPlayer2, MIN_ODDS)
      : MIN_ODDS;

  const player1Percentage =
    total > 0
      ? Math.round((pool.totalStakedPlayer1 / total) * 100)
      : 50;
  const player2Percentage = 100 - player1Percentage;

  return {
    player1Odds: Math.round(player1Odds * 100) / 100,
    player2Odds: Math.round(player2Odds * 100) / 100,
    player1Percentage,
    player2Percentage,
  };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

interface UsePredictionPoolReturn {
  /** The on-chain prediction pool state. */
  pool: PredictionPool | null;
  /** Derived pari-mutuel odds. */
  odds: PredictionOdds | null;
  /** Whether the initial fetch is in progress. */
  loading: boolean;
  /** Error message if fetching/decoding failed. */
  error: string | null;
  /** Force-refresh the pool data. */
  refresh: () => void;
}

/**
 * Subscribe to the on-chain PredictionPool account for a game and compute
 * live odds. Uses `connection.onAccountChange` for real-time updates.
 */
export function usePredictionPool(
  gameId: string
): UsePredictionPoolReturn {
  const { connection } = useConnection();
  const [pool, setPool] = useState<PredictionPool | null>(null);
  const [odds, setOdds] = useState<PredictionOdds | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const subIdRef = useRef<number | null>(null);

  // Parse gameId into PublicKey
  const entityPda = (() => {
    try {
      return new PublicKey(gameId);
    } catch {
      return null;
    }
  })();

  // Derive the Anchor prediction pool PDA: seeds = ["prediction_pool", game_entity]
  const poolPda = (() => {
    if (!entityPda) return null;
    try {
      const [pda] = PublicKey.findProgramAddressSync(
        [Buffer.from(PREDICTION_POOL_SEED), entityPda.toBuffer()],
        PREDICTION_PROGRAM_ID,
      );
      return pda;
    } catch {
      return null;
    }
  })();

  const handleData = useCallback(
    (data: Buffer) => {
      try {
        const decoded = decodePredictionPool(data, gameId);
        setPool(decoded);
        setOdds(calculateOdds(decoded));
        setError(null);
      } catch (err) {
        console.error("[usePredictionPool] Decode error:", err);
        setError("Failed to decode prediction pool");
      }
    },
    [gameId]
  );

  const fetchAndSubscribe = useCallback(() => {
    if (!poolPda) {
      setError("Invalid game ID for prediction pool");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    // Initial fetch
    connection
      .getAccountInfo(poolPda)
      .then((info) => {
        if (info?.data) {
          handleData(info.data as Buffer);
        } else {
          // Account may not exist yet (no predictions placed)
          setPool(null);
          setOdds(null);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("[usePredictionPool] Fetch error:", err);
        setError("Failed to fetch prediction pool");
        setLoading(false);
      });

    // Subscribe for real-time updates
    subIdRef.current = connection.onAccountChange(
      poolPda,
      (accountInfo) => {
        handleData(accountInfo.data as Buffer);
      },
      "processed"
    );
  }, [poolPda, connection, handleData]);

  useEffect(() => {
    fetchAndSubscribe();

    return () => {
      if (subIdRef.current !== null) {
        connection
          .removeAccountChangeListener(subIdRef.current)
          .catch(() => {
            // Ignore cleanup errors
          });
        subIdRef.current = null;
      }
    };
  }, [fetchAndSubscribe, connection]);

  const refresh = useCallback(() => {
    // Tear down existing subscription
    if (subIdRef.current !== null) {
      connection
        .removeAccountChangeListener(subIdRef.current)
        .catch(() => {});
      subIdRef.current = null;
    }
    setPool(null);
    setOdds(null);
    fetchAndSubscribe();
  }, [connection, fetchAndSubscribe]);

  return { pool, odds, loading, error, refresh };
}
