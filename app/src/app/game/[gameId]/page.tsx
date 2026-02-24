"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { GameBoard } from "@/components/game/game-board";
import { GameTimer } from "@/components/game/game-timer";
import { GameScore } from "@/components/game/game-score";
import { PredictionPanel } from "@/components/prediction/prediction-panel";
import { Crown, User, Radio, Loader2, Eye } from "lucide-react";
import { useGameState } from "@/hooks/use-game-state";
import { useGameActions } from "@/hooks/use-game-actions";
import { usePredictionPool } from "@/hooks/use-prediction-pool";
import { GRID_CELLS } from "@/lib/constants";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";

export default function GamePage() {
  const params = useParams<{ gameId: string }>();
  const router = useRouter();
  const gameId = params.gameId;
  const { publicKey } = useWallet();

  const { gameState, loading, error } = useGameState(gameId);
  const { claimCell, endGame, loading: actionLoading, error: actionError } = useGameActions();
  const { pool } = usePredictionPool(gameId);

  const [lastCaptured, setLastCaptured] = useState<number | null>(null);
  const endGameFiredRef = React.useRef(false);

  // Determine which player we are (must be before callbacks that reference playerNum)
  const playerNum = useMemo(() => {
    if (!publicKey || !gameState) return null;
    const myKey = publicKey.toBase58();
    if (gameState.player1 === myKey) return 1;
    if (gameState.player2 === myKey) return 2;
    return null; // spectator
  }, [publicKey, gameState]);

  const isMyTurn = playerNum !== null && gameState?.currentTurn === playerNum;

  // Reset endGame guard when gameId changes
  useEffect(() => {
    endGameFiredRef.current = false;
  }, [gameId]);

  // Handle timer expiry — call endGame on-chain
  const handleTimerExpire = useCallback(async () => {
    if (endGameFiredRef.current || !playerNum) return;
    endGameFiredRef.current = true;
    const entityPda = new PublicKey(gameId);
    await endGame(entityPda);
  }, [gameId, playerNum, endGame]);

  // Redirect to results when game finishes
  useEffect(() => {
    if (gameState?.status === "finished") {
      router.push(`/results/${gameId}`);
    }
  }, [gameState?.status, gameId, router]);

  // Compute remaining time
  const timerInfo = useMemo(() => {
    if (!gameState || !gameState.startedAt) {
      return { total: gameState?.timeLimitSeconds ?? 120, remaining: gameState?.timeLimitSeconds ?? 120, running: false };
    }
    const elapsed = Math.floor(Date.now() / 1000) - gameState.startedAt;
    const remaining = Math.max(0, gameState.timeLimitSeconds - elapsed);
    return {
      total: gameState.timeLimitSeconds,
      remaining,
      running: gameState.status === "active" && remaining > 0,
    };
  }, [gameState]);

  // Handle cell click
  const handleCellClick = useCallback(async (index: number) => {
    if (!gameState || gameState.status !== "active" || !isMyTurn || actionLoading) return;
    if (gameState.grid[index] === playerNum) return; // already own this cell

    const row = Math.floor(index / 8);
    const col = index % 8;
    const entityPda = new PublicKey(gameId);

    setLastCaptured(index);
    await claimCell(entityPda, row, col);
  }, [gameState, isMyTurn, actionLoading, playerNum, gameId, claimCell]);

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-respawn-neon animate-spin" />
        <span className="ml-3 text-respawn-muted">Loading game...</span>
      </div>
    );
  }

  // Error state
  if (error || !gameState) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="card-dark text-center p-8">
          <p className="text-respawn-danger mb-2">Failed to load game</p>
          <p className="text-respawn-muted text-sm">{error ?? "Game not found"}</p>
        </div>
      </div>
    );
  }

  // Waiting for opponent
  if (gameState.status === "waiting") {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 text-center">
        <div className="card-dark p-8">
          <Loader2 className="w-10 h-10 text-respawn-neon animate-spin mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">Waiting for Opponent</h2>
          <p className="text-respawn-muted mb-4">
            Share the challenge link to invite an opponent.
          </p>
          <p className="text-sm font-mono text-respawn-muted break-all">
            Game ID: {gameId}
          </p>
          <p className="text-sm text-respawn-neon mt-2">
            Wager: {(gameState.wagerLamports / LAMPORTS_PER_SOL).toFixed(2)} SOL
          </p>
        </div>
      </div>
    );
  }

  const scores = gameState.scores;
  const currentTurn = gameState.currentTurn;
  const status = gameState.status;
  const wagerSol = gameState.wagerLamports / LAMPORTS_PER_SOL;

  // Default prediction pool for display if none exists
  const displayPool = pool ?? {
    gameId,
    totalStakedPlayer1: 0,
    totalStakedPlayer2: 0,
    predictorCount: 0,
    resolved: false,
    winningSide: null,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Game ID header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="badge-neon">
          <Radio className="w-3 h-3 mr-1 animate-pulse" />
          LIVE
        </div>
        <span className="text-respawn-muted text-sm font-mono">
          Game #{gameId.slice(0, 8)}...
        </span>
        {playerNum ? (
          <span className="text-xs text-respawn-neon">
            You are Player {playerNum}
          </span>
        ) : publicKey ? (
          <span className="text-xs text-respawn-muted flex items-center gap-1">
            <Eye className="w-3 h-3" />
            Spectating
          </span>
        ) : (
          <span className="text-xs text-respawn-muted flex items-center gap-1">
            <Eye className="w-3 h-3" />
            Spectating &middot; Connect wallet to play
          </span>
        )}
      </div>

      {/* Action error display */}
      {actionError && (
        <div className="mb-4 p-3 bg-respawn-danger/10 border border-respawn-danger/30 rounded-lg text-respawn-danger text-sm">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
        {/* ---- Main game area ---- */}
        <div className="flex flex-col gap-6">
          {/* Player info bar */}
          <div className="flex items-center justify-between card-dark py-3 px-5">
            {/* Player 1 */}
            <div
              className={`flex items-center gap-3 ${
                currentTurn === 1 ? "opacity-100" : "opacity-50"
              } transition-opacity`}
            >
              <div className="w-10 h-10 rounded-lg bg-respawn-neon/20 border border-respawn-neon/40 flex items-center justify-center">
                {currentTurn === 1 ? (
                  <Crown className="w-5 h-5 text-respawn-neon" />
                ) : (
                  <User className="w-5 h-5 text-respawn-neon" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-respawn-neon">
                  Player 1 {playerNum === 1 ? "(You)" : ""}
                </p>
                <p className="text-xs text-respawn-muted font-mono">
                  {scores.player1} cells
                </p>
              </div>
              {currentTurn === 1 && isMyTurn && (
                <span className="badge-neon text-[10px] ml-2">YOUR TURN</span>
              )}
            </div>

            {/* VS */}
            <span className="text-respawn-muted font-bold text-sm">VS</span>

            {/* Player 2 */}
            <div
              className={`flex items-center gap-3 ${
                currentTurn === 2 ? "opacity-100" : "opacity-50"
              } transition-opacity`}
            >
              {currentTurn === 2 && isMyTurn && (
                <span className="badge-purple text-[10px] mr-2">
                  YOUR TURN
                </span>
              )}
              <div>
                <p className="text-sm font-semibold text-respawn-purple text-right">
                  Player 2 {playerNum === 2 ? "(You)" : ""}
                </p>
                <p className="text-xs text-respawn-muted font-mono text-right">
                  {scores.player2} cells
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-respawn-purple/20 border border-respawn-purple/40 flex items-center justify-center">
                {currentTurn === 2 ? (
                  <Crown className="w-5 h-5 text-respawn-purple" />
                ) : (
                  <User className="w-5 h-5 text-respawn-purple" />
                )}
              </div>
            </div>
          </div>

          {/* Timer + Score row */}
          <div className="grid grid-cols-3 gap-4">
            <GameScore
              label="P1 Territory"
              score={scores.player1}
              total={GRID_CELLS}
              color="neon"
            />
            <GameTimer
              totalSeconds={timerInfo.total}
              remainingSeconds={timerInfo.remaining}
              isRunning={timerInfo.running}
              onExpire={handleTimerExpire}
            />
            <GameScore
              label="P2 Territory"
              score={scores.player2}
              total={GRID_CELLS}
              color="purple"
            />
          </div>

          {/* Board */}
          <GameBoard
            grid={gameState.grid}
            onCellClick={handleCellClick}
            lastCapturedIndex={lastCaptured}
            disabled={status !== "active" || !isMyTurn || actionLoading}
          />
        </div>

        {/* ---- Sidebar ---- */}
        <aside className="flex flex-col gap-6">
          <PredictionPanel
            gameId={gameId}
            pool={displayPool}
          />

          {/* Game info card */}
          <div className="card-dark">
            <h3 className="text-sm font-semibold text-respawn-muted uppercase tracking-wider mb-3">
              Game Info
            </h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-respawn-muted">Wager</dt>
                <dd className="font-mono text-respawn-neon">{wagerSol.toFixed(2)} SOL</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-respawn-muted">Time Limit</dt>
                <dd className="font-mono">
                  {Math.floor(gameState.timeLimitSeconds / 60)}:{String(gameState.timeLimitSeconds % 60).padStart(2, "0")}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-respawn-muted">Total Pot</dt>
                <dd className="font-mono text-respawn-neon">{(wagerSol * 2).toFixed(2)} SOL</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-respawn-muted">Status</dt>
                <dd>
                  <span className="badge-neon text-[10px]">
                    {status.toUpperCase()}
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
