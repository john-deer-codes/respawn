"use client";

import React, { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Trophy,
  ArrowRight,
  RotateCcw,
  Loader2,
  TrendingUp,
  Coins,
  Users,
  Clock,
  Swords,
} from "lucide-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { GameBoard } from "@/components/game/game-board";
import { ResultCard } from "@/components/share/result-card";
import { ShareButton } from "@/components/share/share-button";
import { useGameState } from "@/hooks/use-game-state";
import { usePredictionPool } from "@/hooks/use-prediction-pool";
import type { GameResult } from "@/lib/types";
import { GRID_CELLS } from "@/lib/constants";
import { formatGameId } from "@/lib/game-logic";

export default function ResultsPage() {
  const params = useParams<{ gameId: string }>();
  const router = useRouter();
  const gameId = params.gameId;

  const { gameState, loading, error } = useGameState(gameId);
  const { pool, odds } = usePredictionPool(gameId);

  const result: GameResult | null = useMemo(() => {
    if (!gameState) return null;

    // Only produce results for finished games
    if (gameState.status !== "finished") return null;

    const winner =
      gameState.winner ??
      (gameState.scores.player1 >= gameState.scores.player2 ? 1 : 2);

    // Duration: cap at time limit since games end on timer expiry.
    // If startedAt is available, compute actual elapsed but never exceed the limit.
    const duration = gameState.startedAt
      ? Math.min(
          Math.floor(Date.now() / 1000) - gameState.startedAt,
          gameState.timeLimitSeconds
        )
      : gameState.timeLimitSeconds;

    const truncateAddr = (addr: string | null, fallback: string): string =>
      addr ? `${addr.slice(0, 4)}...${addr.slice(-4)}` : fallback;

    return {
      gameId,
      winner: winner as 1 | 2,
      winnerAddress:
        winner === 1
          ? truncateAddr(gameState.player1, "P1")
          : truncateAddr(gameState.player2, "P2"),
      loserAddress:
        winner === 1
          ? truncateAddr(gameState.player2, "P2")
          : truncateAddr(gameState.player1, "P1"),
      finalGrid: gameState.grid,
      finalScores: gameState.scores,
      totalPot: gameState.wagerLamports * 2,
      duration,
      totalTurns: gameState.turnCount,
    };
  }, [gameState, gameId]);

  // --- Loading ---
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-respawn-neon animate-spin" />
        <span className="ml-3 text-respawn-muted">Loading results...</span>
      </div>
    );
  }

  // --- Error / not found ---
  if (error || !gameState) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="card-dark text-center p-8">
          <p className="text-respawn-danger mb-2">Failed to load results</p>
          <p className="text-respawn-muted text-sm">
            {error ?? "Game not found"}
          </p>
        </div>
      </div>
    );
  }

  // --- Game not finished yet ---
  if (gameState.status !== "finished") {
    const statusLabel =
      gameState.status === "waiting"
        ? "Waiting for opponent"
        : gameState.status === "active"
          ? "Game still in progress"
          : "Game expired";

    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="card-dark text-center p-8 max-w-md">
          <Swords className="w-10 h-10 text-respawn-muted mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">{statusLabel}</h2>
          <p className="text-respawn-muted text-sm mb-6">
            Results will be available once the game finishes.
          </p>
          <button
            type="button"
            onClick={() => router.push(`/game/${gameId}`)}
            className="btn-neon text-sm px-6 py-2"
          >
            Go to Game
          </button>
        </div>
      </div>
    );
  }

  // --- Game finished but result derivation failed (should not happen) ---
  if (!result) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="card-dark text-center p-8">
          <p className="text-respawn-danger mb-2">
            Unable to compute results
          </p>
          <p className="text-respawn-muted text-sm">
            Game data may be incomplete.
          </p>
        </div>
      </div>
    );
  }

  const { winner } = result;
  const scores = result.finalScores;
  const potSol = result.totalPot / LAMPORTS_PER_SOL;
  const durationMin = Math.floor(result.duration / 60);
  const durationSec = String(result.duration % 60).padStart(2, "0");

  // Prediction pool summary
  const totalPredictionSol = pool
    ? (pool.totalStakedPlayer1 + pool.totalStakedPlayer2) / LAMPORTS_PER_SOL
    : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      {/* ---- Winner Banner ---- */}
      <div className="text-center mb-10 animate-slide-up">
        <div
          className={`w-20 h-20 mx-auto mb-4 rounded-2xl flex items-center justify-center ${
            winner === 1
              ? "bg-respawn-neon/10 border border-respawn-neon/30"
              : "bg-respawn-purple/10 border border-respawn-purple/30"
          }`}
        >
          <Trophy
            className={`w-10 h-10 ${
              winner === 1 ? "text-respawn-neon" : "text-respawn-purple"
            }`}
          />
        </div>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight">
          <span
            className={
              winner === 1
                ? "text-respawn-neon text-glow-neon"
                : "text-respawn-purple text-glow-purple"
            }
          >
            Player {winner}
          </span>{" "}
          Wins!
        </h1>
        <p className="text-respawn-muted mt-2">
          Game #{formatGameId(gameId)} &middot; {durationMin}:{durationSec}{" "}
          &middot; {result.totalTurns} turns
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* ---- Final Board ---- */}
        <div>
          <h3 className="text-sm font-semibold text-respawn-muted uppercase tracking-wider mb-4">
            Final Board State
          </h3>
          <GameBoard grid={result.finalGrid} disabled />
        </div>

        {/* ---- Score Breakdown & Share ---- */}
        <div className="flex flex-col gap-6">
          {/* Score breakdown */}
          <div className="card-dark">
            <h3 className="text-sm font-semibold text-respawn-muted uppercase tracking-wider mb-4">
              Score Breakdown
            </h3>
            <div className="space-y-4">
              {/* P1 bar */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-respawn-neon font-medium">
                    Player 1{" "}
                    <span className="text-respawn-muted font-mono text-xs">
                      ({result.winner === 1
                        ? result.winnerAddress
                        : result.loserAddress})
                    </span>
                  </span>
                  <span className="font-mono">
                    {scores.player1} / {GRID_CELLS}
                  </span>
                </div>
                <div className="h-3 bg-respawn-dark rounded-full overflow-hidden">
                  <div
                    className="h-full bg-respawn-neon rounded-full transition-all duration-700"
                    style={{
                      width: `${(scores.player1 / GRID_CELLS) * 100}%`,
                    }}
                  />
                </div>
              </div>
              {/* P2 bar */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-respawn-purple font-medium">
                    Player 2{" "}
                    <span className="text-respawn-muted font-mono text-xs">
                      ({result.winner === 2
                        ? result.winnerAddress
                        : result.loserAddress})
                    </span>
                  </span>
                  <span className="font-mono">
                    {scores.player2} / {GRID_CELLS}
                  </span>
                </div>
                <div className="h-3 bg-respawn-dark rounded-full overflow-hidden">
                  <div
                    className="h-full bg-respawn-purple rounded-full transition-all duration-700"
                    style={{
                      width: `${(scores.player2 / GRID_CELLS) * 100}%`,
                    }}
                  />
                </div>
              </div>
              {/* Empty */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-respawn-muted font-medium">
                    Unclaimed
                  </span>
                  <span className="font-mono">
                    {GRID_CELLS - scores.player1 - scores.player2} /{" "}
                    {GRID_CELLS}
                  </span>
                </div>
                <div className="h-3 bg-respawn-dark rounded-full overflow-hidden">
                  <div
                    className="h-full bg-respawn-dark-border rounded-full transition-all duration-700"
                    style={{
                      width: `${((GRID_CELLS - scores.player1 - scores.player2) / GRID_CELLS) * 100}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Pot info */}
            <div className="mt-6 pt-4 border-t border-respawn-dark-border">
              <div className="flex justify-between text-sm">
                <span className="text-respawn-muted">Total Pot</span>
                <span className="font-mono text-respawn-neon font-bold">
                  {potSol.toFixed(2)} SOL
                </span>
              </div>
              <div className="flex justify-between text-sm mt-2">
                <span className="text-respawn-muted">Winner Takes</span>
                <span className="font-mono text-respawn-neon">
                  {potSol.toFixed(2)} SOL
                </span>
              </div>
            </div>
          </div>

          {/* ---- Prediction Market Results ---- */}
          {pool && pool.predictorCount > 0 && (
            <div className="card-dark">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-respawn-purple" />
                <h3 className="text-sm font-semibold text-respawn-muted uppercase tracking-wider">
                  Prediction Market
                </h3>
                {pool.resolved && (
                  <span className="badge-neon text-[10px] ml-auto">
                    RESOLVED
                  </span>
                )}
              </div>

              {/* Odds bar (final) */}
              {odds && (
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
              )}

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-respawn-dark rounded-lg p-2 text-center">
                  <Coins className="w-3.5 h-3.5 text-respawn-muted mx-auto mb-1" />
                  <p className="text-xs font-mono text-white">
                    {totalPredictionSol.toFixed(2)}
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
                <div className="bg-respawn-dark rounded-lg p-2 text-center">
                  <Clock className="w-3.5 h-3.5 text-respawn-muted mx-auto mb-1" />
                  <p className="text-xs font-mono text-white">
                    P{pool.winningSide ?? "?"}
                  </p>
                  <p className="text-[10px] text-respawn-muted">Winner</p>
                </div>
              </div>
            </div>
          )}

          {/* Shareable result card */}
          <ResultCard result={result} />

          {/* Action buttons */}
          <div className="flex gap-3">
            <ShareButton gameId={gameId} result={result} />
            <a
              href="/create"
              className="btn-neon-outline flex-1 flex items-center justify-center gap-2 text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </a>
            <a
              href="/"
              className="btn-purple-outline flex items-center justify-center gap-2 text-sm px-4"
            >
              Lobby
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
