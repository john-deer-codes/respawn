"use client";

import React, { useCallback, useMemo, useState } from "react";
import { PublicKey, Transaction, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { useConnection, useWallet, useAnchorWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider, Program, BN, Idl } from "@coral-xyz/anchor";
import { TrendingUp, Coins, Users, Loader2 } from "lucide-react";
import type { PredictionPool, PredictionOdds } from "@/lib/types";
import {
  PREDICTION_PROGRAM_ID,
  PREDICTION_POOL_SEED,
  PREDICTION_SEED,
} from "@/lib/constants";
import IDL_JSON from "@/lib/idl/respawn_predictions.json";

interface PredictionPanelProps {
  gameId: string;
  pool: PredictionPool;
}

function computeOdds(pool: PredictionPool): PredictionOdds {
  const total = pool.totalStakedPlayer1 + pool.totalStakedPlayer2;
  if (total === 0) {
    return {
      player1Odds: 2.0,
      player2Odds: 2.0,
      player1Percentage: 50,
      player2Percentage: 50,
    };
  }
  const p1Pct = (pool.totalStakedPlayer1 / total) * 100;
  const p2Pct = (pool.totalStakedPlayer2 / total) * 100;
  const p1Odds =
    pool.totalStakedPlayer1 > 0 ? total / pool.totalStakedPlayer1 : 99;
  const p2Odds =
    pool.totalStakedPlayer2 > 0 ? total / pool.totalStakedPlayer2 : 99;
  return {
    player1Odds: Math.round(p1Odds * 100) / 100,
    player2Odds: Math.round(p2Odds * 100) / 100,
    player1Percentage: Math.round(p1Pct),
    player2Percentage: Math.round(p2Pct),
  };
}

export function PredictionPanel({ gameId, pool }: PredictionPanelProps) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const anchorWallet = useAnchorWallet();
  const [stakeInput, setStakeInput] = useState("0.1");
  const [predicting, setPredicting] = useState(false);
  const [predError, setPredError] = useState<string | null>(null);
  const odds = useMemo(() => computeOdds(pool), [pool]);

  const totalStakedSol =
    (pool.totalStakedPlayer1 + pool.totalStakedPlayer2) / 1e9;

  const handlePredict = useCallback(async (side: 1 | 2) => {
    if (!publicKey || !anchorWallet) {
      setPredError("Connect wallet first");
      return;
    }

    const amountSol = parseFloat(stakeInput);
    if (isNaN(amountSol) || amountSol <= 0) {
      setPredError("Enter a valid stake amount");
      return;
    }

    setPredicting(true);
    setPredError(null);

    try {
      const gameEntity = new PublicKey(gameId);
      const amountLamports = Math.round(amountSol * LAMPORTS_PER_SOL);

      const [poolPda] = PublicKey.findProgramAddressSync(
        [Buffer.from(PREDICTION_POOL_SEED), gameEntity.toBuffer()],
        PREDICTION_PROGRAM_ID,
      );
      // Prediction PDA seeds: ["prediction", pool_pda, predictor] (matches Rust)
      const [predictionPda] = PublicKey.findProgramAddressSync(
        [Buffer.from(PREDICTION_SEED), poolPda.toBuffer(), publicKey.toBuffer()],
        PREDICTION_PROGRAM_ID,
      );

      const provider = new AnchorProvider(connection, anchorWallet, { commitment: "confirmed" });
      const program = new Program(IDL_JSON as unknown as Idl, provider);

      const ix = await program.methods
        .placePrediction(side, new BN(amountLamports))
        .accounts({
          predictor: publicKey,
          gameEntity,
          pool: poolPda,
          prediction: predictionPda,
          systemProgram: PublicKey.default,
        })
        .instruction();

      const tx = new Transaction().add(ix);
      tx.feePayer = publicKey;
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

      const sig = await sendTransaction(tx, connection);
      await connection.confirmTransaction(sig, "confirmed");
      console.log(`[PredictionPanel] Predicted P${side} with ${amountSol} SOL, tx:`, sig);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Prediction failed";
      console.error("[PredictionPanel] Error:", err);
      setPredError(msg);
    } finally {
      setPredicting(false);
    }
  }, [publicKey, anchorWallet, stakeInput, gameId, connection, sendTransaction]);

  return (
    <div className="card-dark">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="w-4 h-4 text-respawn-purple" />
        <h3 className="text-sm font-semibold uppercase tracking-wider text-respawn-muted">
          Predictions
        </h3>
      </div>

      {/* Odds bar */}
      <div className="mb-4">
        <div className="flex justify-between text-xs mb-1">
          <span className="text-respawn-neon font-medium">
            P1 &middot; {odds.player1Percentage}%
          </span>
          <span className="text-respawn-purple font-medium">
            {odds.player2Percentage}% &middot; P2
          </span>
        </div>
        <div className="h-2.5 bg-respawn-dark rounded-full overflow-hidden flex">
          <div
            className="bg-respawn-neon transition-all duration-500"
            style={{ width: `${odds.player1Percentage}%` }}
          />
          <div
            className="bg-respawn-purple transition-all duration-500"
            style={{ width: `${odds.player2Percentage}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-respawn-muted mt-1">
          <span>x{odds.player1Odds}</span>
          <span>x{odds.player2Odds}</span>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="bg-respawn-dark rounded-lg p-2 text-center">
          <Coins className="w-3.5 h-3.5 text-respawn-muted mx-auto mb-1" />
          <p className="text-xs font-mono text-white">
            {totalStakedSol.toFixed(2)}
          </p>
          <p className="text-[10px] text-respawn-muted">Total SOL</p>
        </div>
        <div className="bg-respawn-dark rounded-lg p-2 text-center">
          <Users className="w-3.5 h-3.5 text-respawn-muted mx-auto mb-1" />
          <p className="text-xs font-mono text-white">
            {pool.predictorCount}
          </p>
          <p className="text-[10px] text-respawn-muted">Predictors</p>
        </div>
      </div>

      {/* Stake input */}
      <div className="mb-4">
        <label
          htmlFor="stake-input"
          className="text-xs text-respawn-muted mb-1 block"
        >
          Your Stake (SOL)
        </label>
        <input
          id="stake-input"
          type="number"
          min="0.01"
          step="0.01"
          value={stakeInput}
          onChange={(e) => setStakeInput(e.target.value)}
          className="input-dark text-sm font-mono"
          placeholder="0.1"
        />
      </div>

      {/* Error display */}
      {predError && (
        <div className="mb-3 p-2 bg-respawn-danger/10 border border-respawn-danger/30 rounded text-respawn-danger text-xs">
          {predError}
        </div>
      )}

      {/* Predict buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handlePredict(1)}
          disabled={predicting || !publicKey}
          className="py-2.5 px-3 rounded-lg text-sm font-semibold bg-respawn-neon/10 text-respawn-neon border border-respawn-neon/20 hover:bg-respawn-neon/20 hover:shadow-neon transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {predicting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Predict P1"}
        </button>
        <button
          type="button"
          onClick={() => handlePredict(2)}
          disabled={predicting || !publicKey}
          className="py-2.5 px-3 rounded-lg text-sm font-semibold bg-respawn-purple/10 text-respawn-purple border border-respawn-purple/20 hover:bg-respawn-purple/20 hover:shadow-purple transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {predicting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Predict P2"}
        </button>
      </div>

      {!publicKey && (
        <p className="text-xs text-respawn-muted text-center mt-3">
          Connect wallet to place predictions
        </p>
      )}

      {pool.resolved && (
        <div className="mt-4 pt-3 border-t border-respawn-dark-border text-center">
          <span className="badge-neon text-[10px]">
            RESOLVED &mdash; P{pool.winningSide} Won
          </span>
        </div>
      )}
    </div>
  );
}
