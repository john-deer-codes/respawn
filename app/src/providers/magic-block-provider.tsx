"use client";

import React, {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { Connection } from "@solana/web3.js";
import { MAGICBLOCK_RPC, MAGICBLOCK_WS } from "@/lib/constants";

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface MagicBlockContextValue {
  /** Connection to the MagicBlock ephemeral rollup. */
  erConnection: Connection;
  /** HTTP RPC endpoint for the ephemeral rollup. */
  erEndpoint: string;
  /** WebSocket endpoint for the ephemeral rollup. */
  erWsEndpoint: string;
}

const MagicBlockContext = createContext<MagicBlockContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface MagicBlockProviderProps {
  children: ReactNode;
}

/**
 * MagicBlockProvider creates a secondary Solana `Connection` that points at
 * MagicBlock's ephemeral rollup (ER) cluster. This connection is used for
 * low-latency game state subscriptions while the primary wallet-adapter
 * connection still points at devnet/mainnet for settlement transactions.
 */
export function MagicBlockProvider({ children }: MagicBlockProviderProps) {
  const value = useMemo<MagicBlockContextValue>(() => {
    const erConnection = new Connection(MAGICBLOCK_RPC, {
      wsEndpoint: MAGICBLOCK_WS,
      commitment: "processed",
    });

    return {
      erConnection,
      erEndpoint: MAGICBLOCK_RPC,
      erWsEndpoint: MAGICBLOCK_WS,
    };
  }, []);

  return (
    <MagicBlockContext.Provider value={value}>
      {children}
    </MagicBlockContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Access the MagicBlock ephemeral rollup connection.
 * Must be used within a <MagicBlockProvider>.
 */
export function useMagicBlock(): MagicBlockContextValue {
  const ctx = useContext(MagicBlockContext);
  if (!ctx) {
    throw new Error("useMagicBlock must be used within a <MagicBlockProvider>");
  }
  return ctx;
}
