"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { Coins, Clock, Rocket, Loader2, AlertCircle } from "lucide-react";
import { TIME_LIMITS, MIN_WAGER_SOL, MAX_WAGER_SOL } from "@/lib/constants";
import { useGameActions } from "@/hooks/use-game-actions";

export function CreateGameForm() {
  const router = useRouter();
  const { publicKey } = useWallet();
  const { createGame, loading: actionLoading, error: actionError } = useGameActions();

  const [wager, setWager] = useState("0.1");
  const [timeLimit, setTimeLimit] = useState<number>(TIME_LIMITS[1].value); // default 2min
  const [localError, setLocalError] = useState<string | null>(null);

  const wagerNum = parseFloat(wager) || 0;
  const isValidWager =
    wagerNum >= MIN_WAGER_SOL && wagerNum <= MAX_WAGER_SOL;

  const handleCreate = async () => {
    if (!isValidWager) return;
    setLocalError(null);

    if (!publicKey) {
      setLocalError("Please connect your wallet first.");
      return;
    }

    const wagerLamports = Math.round(wagerNum * LAMPORTS_PER_SOL);
    const entityPda = await createGame(wagerLamports, timeLimit);

    if (entityPda) {
      router.push(`/game/${entityPda}`);
    }
  };

  const displayError = localError || actionError;

  return (
    <div className="card-dark space-y-6">
      {/* Wager input */}
      <div>
        <label
          htmlFor="wager"
          className="flex items-center gap-2 text-sm font-medium text-white mb-2"
        >
          <Coins className="w-4 h-4 text-respawn-neon" />
          Wager Amount (SOL)
        </label>
        <input
          id="wager"
          type="number"
          min={MIN_WAGER_SOL}
          max={MAX_WAGER_SOL}
          step="0.01"
          value={wager}
          onChange={(e) => setWager(e.target.value)}
          className="input-dark text-lg font-mono"
          placeholder="0.1"
        />
        <div className="flex justify-between mt-1.5">
          <span className="text-xs text-respawn-muted">
            Min: {MIN_WAGER_SOL} SOL
          </span>
          <span className="text-xs text-respawn-muted">
            Max: {MAX_WAGER_SOL} SOL
          </span>
        </div>
        {/* Quick amount buttons */}
        <div className="flex gap-2 mt-3">
          {[0.05, 0.1, 0.25, 0.5, 1].map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setWager(String(amount))}
              className={`flex-1 py-1.5 rounded-lg text-xs font-mono border transition-all ${
                wagerNum === amount
                  ? "bg-respawn-neon/10 border-respawn-neon/40 text-respawn-neon"
                  : "bg-respawn-dark border-respawn-dark-border text-respawn-muted hover:border-respawn-neon/20"
              }`}
            >
              {amount}
            </button>
          ))}
        </div>
      </div>

      {/* Time limit selector */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-white mb-2">
          <Clock className="w-4 h-4 text-respawn-purple" />
          Time Limit
        </label>
        <div className="grid grid-cols-3 gap-3">
          {TIME_LIMITS.map((tl) => (
            <button
              key={tl.value}
              type="button"
              onClick={() => setTimeLimit(tl.value)}
              className={`py-3 rounded-lg text-sm font-medium border transition-all ${
                timeLimit === tl.value
                  ? "bg-respawn-purple/10 border-respawn-purple/40 text-respawn-purple shadow-purple"
                  : "bg-respawn-dark border-respawn-dark-border text-respawn-muted hover:border-respawn-purple/20"
              }`}
            >
              {tl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="bg-respawn-dark rounded-lg p-4">
        <h4 className="text-xs text-respawn-muted uppercase tracking-wider mb-3">
          Game Summary
        </h4>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-respawn-muted">Your Wager</dt>
            <dd className="font-mono text-respawn-neon">
              {isValidWager ? wagerNum.toFixed(2) : "--"} SOL
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-respawn-muted">Total Pot (if matched)</dt>
            <dd className="font-mono text-respawn-neon">
              {isValidWager ? (wagerNum * 2).toFixed(2) : "--"} SOL
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-respawn-muted">Time Limit</dt>
            <dd className="font-mono">
              {TIME_LIMITS.find((t) => t.value === timeLimit)?.label}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-respawn-muted">Grid Size</dt>
            <dd className="font-mono">8 &times; 8</dd>
          </div>
        </dl>
      </div>

      {/* Validation error */}
      {!isValidWager && wager !== "" && (
        <p className="text-respawn-danger text-xs">
          Wager must be between {MIN_WAGER_SOL} and {MAX_WAGER_SOL} SOL.
        </p>
      )}

      {/* Action error */}
      {displayError && (
        <div className="flex items-center gap-2 p-3 bg-respawn-danger/10 border border-respawn-danger/30 rounded-lg">
          <AlertCircle className="w-4 h-4 text-respawn-danger flex-shrink-0" />
          <p className="text-respawn-danger text-xs">{displayError}</p>
        </div>
      )}

      {/* Create button */}
      <button
        type="button"
        onClick={handleCreate}
        disabled={!isValidWager || actionLoading || !publicKey}
        className="btn-neon w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none disabled:hover:scale-100"
      >
        {actionLoading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Creating Game...
          </>
        ) : !publicKey ? (
          <>Connect Wallet to Create</>
        ) : (
          <>
            <Rocket className="w-5 h-5" />
            Create Game
          </>
        )}
      </button>
    </div>
  );
}
