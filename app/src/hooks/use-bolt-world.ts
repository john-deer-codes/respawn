"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PublicKey, Transaction } from "@solana/web3.js";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useAnchorWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider, BN } from "@coral-xyz/anchor";
import {
  FindWorldPda,
  InitializeNewWorld,
} from "@magicblock-labs/bolt-sdk";
import { WORLD_INSTANCE_ID, WORLD_PROGRAM_ID } from "@/lib/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UseBoltWorldReturn {
  /** The PDA of the BOLT world. */
  worldPda: PublicKey | null;
  /** Whether the world PDA has been resolved and is ready for use. */
  isReady: boolean;
  /** Initialize a new world (only needed once per deployment). */
  initializeWorld: () => Promise<string | null>;
  /** Error message if resolution failed. */
  error: string | null;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Manages the BOLT world PDA. Derives the world PDA from the configured
 * WORLD_INSTANCE_ID and provides a one-time initialization function if the
 * world has not yet been created on-chain.
 */
export function useBoltWorld(): UseBoltWorldReturn {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const { publicKey, sendTransaction } = useWallet();

  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Derive the world PDA deterministically from the instance ID
  const worldPda = useMemo(() => {
    try {
      const instanceId = new BN(parseInt(WORLD_INSTANCE_ID, 10));
      const pda = FindWorldPda({
        worldId: instanceId,
      });
      return pda;
    } catch (err) {
      console.error("[useBoltWorld] Failed to derive world PDA:", err);
      return null;
    }
  }, []);

  // Check if the world account exists on-chain
  useEffect(() => {
    if (!worldPda) return;

    let cancelled = false;

    async function check() {
      try {
        const info = await connection.getAccountInfo(worldPda!);
        if (!cancelled) {
          setIsReady(info !== null);
          if (info === null) {
            setError(null); // Not an error, just needs initialization
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("[useBoltWorld] Failed to check world account:", err);
          setError("Failed to check world account");
        }
      }
    }

    check();

    return () => {
      cancelled = true;
    };
  }, [worldPda, connection]);

  // Initialize a new world on-chain (admin action, usually done once)
  const initializeWorld = useCallback(async (): Promise<string | null> => {
    if (!wallet || !publicKey || !worldPda) {
      setError("Wallet not connected");
      return null;
    }

    try {
      setError(null);

      const provider = new AnchorProvider(connection, wallet, {
        commitment: "confirmed",
      });

      const { instruction } = await InitializeNewWorld({
        payer: publicKey,
        connection,
      });

      const tx = new Transaction().add(instruction);
      tx.feePayer = publicKey;
      tx.recentBlockhash = (
        await connection.getLatestBlockhash()
      ).blockhash;

      const signature = await sendTransaction(tx, connection);
      await connection.confirmTransaction(signature, "confirmed");

      setIsReady(true);
      return signature;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to initialize world";
      console.error("[useBoltWorld] initializeWorld error:", err);
      setError(message);
      return null;
    }
  }, [wallet, publicKey, worldPda, connection, sendTransaction]);

  return {
    worldPda,
    isReady,
    initializeWorld,
    error,
  };
}
