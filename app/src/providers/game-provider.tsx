"use client";

import React, {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useGameState } from "@/hooks/use-game-state";
import type { GameState } from "@/lib/types";

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface GameContextValue {
  /** The current game's string identifier (entity PDA base58). */
  currentGameId: string | null;
  /** The entity PDA as a PublicKey. */
  entityPda: PublicKey | null;
  /** Full on-chain game state derived from component accounts. */
  gameState: GameState | null;
  /** Whether the connected wallet is the game creator (player 1). */
  isCreator: boolean;
  /** Whether it is currently the connected wallet's turn. */
  isMyTurn: boolean;
  /** Which player number the connected wallet is (1, 2, or null if spectator). */
  myPlayer: 1 | 2 | null;
  /** Loading state for the game subscription. */
  loading: boolean;
  /** Error message if fetching failed. */
  error: string | null;
  /** Force-refresh the game state. */
  refresh: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface GameProviderProps {
  gameId: string;
  children: ReactNode;
}

/**
 * GameProvider wraps a game page and provides real-time on-chain game state
 * to all child components via React context. It combines the output from
 * useGameState with wallet-awareness to derive convenience flags such as
 * `isCreator` and `isMyTurn`.
 */
export function GameProvider({ gameId, children }: GameProviderProps) {
  const { publicKey } = useWallet();
  const { gameState, loading, error, refresh } = useGameState(gameId);

  const entityPda = useMemo(() => {
    try {
      return new PublicKey(gameId);
    } catch {
      return null;
    }
  }, [gameId]);

  const myPlayer = useMemo<1 | 2 | null>(() => {
    if (!publicKey || !gameState) return null;
    const walletStr = publicKey.toBase58();
    if (gameState.player1 === walletStr) return 1;
    if (gameState.player2 === walletStr) return 2;
    return null;
  }, [publicKey, gameState]);

  const isCreator = myPlayer === 1;

  const isMyTurn = useMemo(() => {
    if (!gameState || myPlayer === null) return false;
    if (gameState.status !== "active") return false;
    return gameState.currentTurn === myPlayer;
  }, [gameState, myPlayer]);

  const value = useMemo<GameContextValue>(
    () => ({
      currentGameId: gameId,
      entityPda,
      gameState,
      isCreator,
      isMyTurn,
      myPlayer,
      loading,
      error,
      refresh,
    }),
    [gameId, entityPda, gameState, isCreator, isMyTurn, myPlayer, loading, error, refresh]
  );

  return (
    <GameContext.Provider value={value}>{children}</GameContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Access the current game context.
 * Must be used within a <GameProvider>.
 */
export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error("useGame must be used within a <GameProvider>");
  }
  return ctx;
}
