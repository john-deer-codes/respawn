"use client";

import { useCallback, useState } from "react";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  useConnection,
  useWallet,
  useAnchorWallet,
} from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import {
  FindWorldPda,
  AddEntity,
  InitializeComponent,
  ApplySystem,
} from "@magicblock-labs/bolt-sdk";
import {
  WORLD_INSTANCE_ID,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  GAME_CONFIG_COMPONENT_ID,
  INIT_GAME_SYSTEM_ID,
  JOIN_GAME_SYSTEM_ID,
  CLAIM_CELL_SYSTEM_ID,
  END_GAME_SYSTEM_ID,
} from "@/lib/constants";
import {
  buildCreateEscrowIx,
  buildCreatePoolIx,
  buildMatchWagerIx,
} from "@/lib/anchor-instructions";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface UseGameActionsReturn {
  createGame: (wagerLamports: number, timeLimit: number) => Promise<string | null>;
  joinGame: (entityPda: PublicKey) => Promise<string | null>;
  claimCell: (entityPda: PublicKey, row: number, col: number) => Promise<string | null>;
  endGame: (entityPda: PublicKey) => Promise<string | null>;
  loading: boolean;
  error: string | null;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useGameActions(): UseGameActionsReturn {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const anchorWallet = useAnchorWallet();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function getWorldPda(): PublicKey {
    const instanceId = new BN(parseInt(WORLD_INSTANCE_ID, 10));
    return FindWorldPda({ worldId: instanceId });
  }

  async function sendTx(tx: Transaction): Promise<string> {
    if (!publicKey) throw new Error("Wallet not connected");
    tx.feePayer = publicKey;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    const signature = await sendTransaction(tx, connection);
    await connection.confirmTransaction(signature, "confirmed");
    return signature;
  }

  // ---------------------------------------------------------------------------
  // createGame
  // ---------------------------------------------------------------------------

  const createGame = useCallback(
    async (wagerLamports: number, timeLimit: number): Promise<string | null> => {
      if (!publicKey || !anchorWallet) {
        setError("Wallet not connected");
        return null;
      }

      setLoading(true);
      setError(null);

      try {
        const worldPda = getWorldPda();

        // 1. Add a new entity
        const addEntityResult = await AddEntity({
          payer: publicKey,
          world: worldPda,
          connection,
        });
        const entityPda = addEntityResult.entityPda;

        // 2. Initialize component accounts (each component is its own program)
        const initGrid = await InitializeComponent({
          payer: publicKey,
          entity: entityPda,
          componentId: GRID_STATE_COMPONENT_ID,
        });

        const initPlayers = await InitializeComponent({
          payer: publicKey,
          entity: entityPda,
          componentId: PLAYER_STATE_COMPONENT_ID,
        });

        const initConfig = await InitializeComponent({
          payer: publicKey,
          entity: entityPda,
          componentId: GAME_CONFIG_COMPONENT_ID,
        });

        // 3. Call init_game system
        const initGameIx = await ApplySystem({
          authority: publicKey,
          systemId: INIT_GAME_SYSTEM_ID,
          world: worldPda,
          entities: [
            {
              entity: entityPda,
              components: [
                { componentId: GRID_STATE_COMPONENT_ID },
                { componentId: PLAYER_STATE_COMPONENT_ID },
                { componentId: GAME_CONFIG_COMPONENT_ID },
              ],
            },
          ],
          args: {
            wager_lamports: new BN(wagerLamports),
            time_limit: new BN(timeLimit),
          },
        });

        // 4. Create escrow + prediction pool (Anchor)
        const escrowIx = await buildCreateEscrowIx(publicKey, entityPda, wagerLamports);
        const poolIx = await buildCreatePoolIx(publicKey, entityPda);

        // 5. Build and send
        const tx = new Transaction()
          .add(addEntityResult.instruction)
          .add(initGrid.instruction)
          .add(initPlayers.instruction)
          .add(initConfig.instruction)
          .add(initGameIx.instruction)
          .add(escrowIx)
          .add(poolIx);

        const signature = await sendTx(tx);
        console.log("[useGameActions] Game created:", entityPda.toBase58(), "tx:", signature);
        return entityPda.toBase58();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to create game";
        console.error("[useGameActions] createGame error:", err);
        setError(message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [publicKey, anchorWallet, connection, sendTransaction]
  );

  // ---------------------------------------------------------------------------
  // joinGame
  // ---------------------------------------------------------------------------

  const joinGame = useCallback(
    async (entityPda: PublicKey): Promise<string | null> => {
      if (!publicKey || !anchorWallet) {
        setError("Wallet not connected");
        return null;
      }

      setLoading(true);
      setError(null);

      try {
        const worldPda = getWorldPda();

        // 1. Match wager on Anchor escrow
        const matchWagerIx = await buildMatchWagerIx(publicKey, entityPda);

        // 2. Join BOLT game
        const joinIx = await ApplySystem({
          authority: publicKey,
          systemId: JOIN_GAME_SYSTEM_ID,
          world: worldPda,
          entities: [
            {
              entity: entityPda,
              components: [
                { componentId: PLAYER_STATE_COMPONENT_ID },
                { componentId: GAME_CONFIG_COMPONENT_ID },
              ],
            },
          ],
        });

        const tx = new Transaction()
          .add(matchWagerIx)
          .add(joinIx.instruction);
        const signature = await sendTx(tx);
        console.log("[useGameActions] Joined game:", entityPda.toBase58(), "tx:", signature);
        return signature;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to join game";
        console.error("[useGameActions] joinGame error:", err);
        setError(message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [publicKey, anchorWallet, connection, sendTransaction]
  );

  // ---------------------------------------------------------------------------
  // claimCell
  // ---------------------------------------------------------------------------

  const claimCell = useCallback(
    async (entityPda: PublicKey, row: number, col: number): Promise<string | null> => {
      if (!publicKey || !anchorWallet) {
        setError("Wallet not connected");
        return null;
      }

      setLoading(true);
      setError(null);

      try {
        const worldPda = getWorldPda();

        const claimIx = await ApplySystem({
          authority: publicKey,
          systemId: CLAIM_CELL_SYSTEM_ID,
          world: worldPda,
          entities: [
            {
              entity: entityPda,
              components: [
                { componentId: GRID_STATE_COMPONENT_ID },
                { componentId: PLAYER_STATE_COMPONENT_ID },
                { componentId: GAME_CONFIG_COMPONENT_ID },
              ],
            },
          ],
          args: {
            row: new BN(row),
            col: new BN(col),
          },
        });

        const tx = new Transaction().add(claimIx.instruction);
        const signature = await sendTx(tx);
        console.log(`[useGameActions] Claimed cell (${row},${col}):`, "tx:", signature);
        return signature;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to claim cell";
        console.error("[useGameActions] claimCell error:", err);
        setError(message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [publicKey, anchorWallet, connection, sendTransaction]
  );

  // ---------------------------------------------------------------------------
  // endGame
  // ---------------------------------------------------------------------------

  const endGame = useCallback(
    async (entityPda: PublicKey): Promise<string | null> => {
      if (!publicKey || !anchorWallet) {
        setError("Wallet not connected");
        return null;
      }

      setLoading(true);
      setError(null);

      try {
        const worldPda = getWorldPda();

        const endIx = await ApplySystem({
          authority: publicKey,
          systemId: END_GAME_SYSTEM_ID,
          world: worldPda,
          entities: [
            {
              entity: entityPda,
              components: [
                { componentId: GRID_STATE_COMPONENT_ID },
                { componentId: PLAYER_STATE_COMPONENT_ID },
                { componentId: GAME_CONFIG_COMPONENT_ID },
              ],
            },
          ],
        });

        const tx = new Transaction().add(endIx.instruction);
        const signature = await sendTx(tx);
        console.log("[useGameActions] Game ended:", entityPda.toBase58(), "tx:", signature);
        return signature;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to end game";
        console.error("[useGameActions] endGame error:", err);
        setError(message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [publicKey, anchorWallet, connection, sendTransaction]
  );

  return { createGame, joinGame, claimCell, endGame, loading, error };
}
