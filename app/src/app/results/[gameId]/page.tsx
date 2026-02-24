"use client";

import React, { useMemo } from "react";
import { useParams } from "next/navigation";
import { Trophy, ArrowRight, RotateCcw, Loader2 } from "lucide-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { GameBoard } from "@/components/game/game-board";
import { ResultCard } from "@/components/share/result-card";
import { ShareButton } from "@/components/share/share-button";
import { useGameState } from "@/hooks/use-game-state";
import type { GameResult } from "@/lib/types";
import { GRID_CELLS } from "@/lib/constants";

export default function ResultsPage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;

  const { gameState, loading, error } = useGameState(gameId);

  const result: GameResult | null = useMemo(() => {
    if (!gameState) return null;

    const winner = gameState.winner ?? (gameState.scores.player1 >= gameState.scores.player2 ? 1 : 2);
    const duration = gameState.startedAt
      ? Math.floor(Date.now() / 1000) - gameState.startedAt
      : 0;

    return {
      gameId,
      winner: winner as 1 | 2,
      winnerAddress: winner === 1
        ? (gameState.player1 ? `${gameState.player1.slice(0, 4)}...${gameState.player1.slice(-4)}` : "P1")
        : (gameState.player2 ? `${gameState.player2.slice(0, 4)}...${gameState.player2.slice(-4)}` : "P2"),
      loserAddress: winner === 1
        ? (gameState.player2 ? `${gameState.player2.slice(0, 4)}...${gameState.player2.slice(-4)}` : "P2")
        : (gameState.player1 ? `${gameState.player1.slice(0, 4)}...${gameState.player1.slice(-4)}` : "P1"),
      finalGrid: gameState.grid,
      finalScores: gameState.scores,
      totalPot: gameState.wagerLamports * 2,
      duration,
      totalTurns: gameState.turnCount,
    };
  }, [gameState, gameId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-respawn-neon animate-spin" />
        <span className="ml-3 text-respawn-muted">Loading results...</span>
      </div>
    );
  }

  if (error || !gameState || !result) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="card-dark text-center p-8">
          <p className="text-respawn-danger mb-2">Failed to load results</p>
          <p className="text-respawn-muted text-sm">{error ?? "Game not found"}</p>
        </div>
      </div>
    );
  }

  const { winner } = result;
  const scores = result.finalScores;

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
          Game #{gameId.slice(0, 8)}... &middot;{" "}
          {Math.floor(result.duration / 60)}:{String(result.duration % 60).padStart(2, "0")} &middot;{" "}
          {result.totalTurns} turns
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
                    Player 1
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
                    Player 2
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
                    {GRID_CELLS - scores.player1 - scores.player2} / {GRID_CELLS}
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
                  {(result.totalPot / LAMPORTS_PER_SOL).toFixed(2)} SOL
                </span>
              </div>
            </div>
          </div>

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
