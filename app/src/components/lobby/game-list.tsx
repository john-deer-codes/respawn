"use client";

import React from "react";
import {
  Swords,
  Clock,
  Coins,
  Users,
  ArrowRight,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import type { GameListItem } from "@/lib/types";
import { formatGameId } from "@/lib/game-logic";
import { useGameList } from "@/hooks/use-game-list";

function statusBadge(status: GameListItem["status"]) {
  switch (status) {
    case "waiting":
      return <span className="badge-neon text-[10px]">WAITING</span>;
    case "active":
      return (
        <span className="badge-neon text-[10px]">
          <span className="w-1.5 h-1.5 rounded-full bg-respawn-neon inline-block mr-1 animate-pulse" />
          LIVE
        </span>
      );
    case "finished":
      return <span className="badge-purple text-[10px]">FINISHED</span>;
    case "expired":
      return <span className="badge-danger text-[10px]">EXPIRED</span>;
  }
}

function formatTimeLimit(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}min`;
}

export function GameList() {
  const { games, loading, error, refresh } = useGameList();

  if (loading) {
    return (
      <div className="card-dark text-center py-12">
        <Loader2 className="w-8 h-8 text-respawn-neon mx-auto mb-3 animate-spin" />
        <p className="text-respawn-muted text-sm">Loading games...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card-dark text-center py-12">
        <AlertCircle className="w-8 h-8 text-respawn-danger mx-auto mb-3" />
        <p className="text-respawn-danger text-sm mb-4">{error}</p>
        <button
          onClick={refresh}
          className="btn-neon-outline text-sm inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="card-dark text-center py-12">
        <Swords className="w-10 h-10 text-respawn-muted mx-auto mb-3" />
        <p className="text-respawn-muted">No active games</p>
        <a
          href="/create"
          className="btn-neon-outline text-sm mt-4 inline-flex items-center gap-2"
        >
          Create the first game
          <ArrowRight className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end mb-2">
        <button
          onClick={refresh}
          className="text-xs text-respawn-muted hover:text-respawn-neon flex items-center gap-1 transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          Refresh
        </button>
      </div>

      {games.map((game) => (
        <a
          key={game.gameId}
          href={
            game.status === "finished"
              ? `/results/${game.gameId}`
              : `/game/${game.gameId}`
          }
          className="card-dark-hover flex items-center justify-between group"
        >
          {/* Left: Game info */}
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-respawn-neon/10 border border-respawn-neon/20 flex items-center justify-center group-hover:shadow-neon transition-shadow">
              <Swords className="w-5 h-5 text-respawn-neon" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold font-mono">
                  #{formatGameId(game.gameId)}
                </span>
                {statusBadge(game.status)}
              </div>
              <div className="flex items-center gap-3 mt-1 text-xs text-respawn-muted">
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {game.player2 ? "2/2" : "1/2"}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTimeLimit(game.timeLimitSeconds)}
                </span>
                <span className="flex items-center gap-1">
                  <Coins className="w-3 h-3" />
                  {(game.wagerLamports / 1e9).toFixed(2)} SOL
                </span>
              </div>
            </div>
          </div>

          {/* Right: Score or Join */}
          <div className="flex items-center gap-3">
            {game.status === "active" && (
              <div className="text-right">
                <div className="text-xs">
                  <span className="text-respawn-neon font-mono">
                    {game.scores.player1}
                  </span>
                  <span className="text-respawn-muted mx-1">-</span>
                  <span className="text-respawn-purple font-mono">
                    {game.scores.player2}
                  </span>
                </div>
              </div>
            )}
            {game.status === "waiting" && (
              <span className="text-xs text-respawn-neon font-medium group-hover:underline">
                Join Game
              </span>
            )}
            <ArrowRight className="w-4 h-4 text-respawn-muted group-hover:text-respawn-neon transition-colors" />
          </div>
        </a>
      ))}
    </div>
  );
}
