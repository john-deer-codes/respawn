"use client";

import React, { useMemo } from "react";
import type { GameResult, CellOwner } from "@/lib/types";
import { GRID_SIZE } from "@/lib/constants";

interface ResultCardProps {
  result: GameResult;
}

const CELL_EMOJI: Record<CellOwner, string> = {
  0: "\u2B1B", // black square
  1: "\uD83D\uDFE9", // green square
  2: "\uD83D\uDFEA", // purple square
};

export function ResultCard({ result }: ResultCardProps) {
  const emojiGrid = useMemo(() => {
    const rows: string[] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      let row = "";
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = result.finalGrid[r * GRID_SIZE + c];
        row += CELL_EMOJI[cell];
      }
      rows.push(row);
    }
    return rows;
  }, [result.finalGrid]);

  const shareText = useMemo(() => {
    const lines = [
      `RESPAWN #${result.gameId}`,
      `Player ${result.winner} wins! ${result.finalScores.player1}-${result.finalScores.player2}`,
      "",
      ...emojiGrid,
      "",
      `Pot: ${(result.totalPot / 1e9).toFixed(2)} SOL`,
      `${result.totalTurns} turns in ${Math.floor(result.duration / 60)}:${String(result.duration % 60).padStart(2, "0")}`,
    ];
    return lines.join("\n");
  }, [result, emojiGrid]);

  return (
    <div className="card-dark">
      <h3 className="text-sm font-semibold text-respawn-muted uppercase tracking-wider mb-3">
        Share Result
      </h3>

      {/* Emoji grid preview */}
      <div className="bg-respawn-dark rounded-lg p-3 font-mono text-sm leading-relaxed select-all">
        <p className="text-respawn-neon font-semibold text-xs mb-1">
          RESPAWN #{result.gameId}
        </p>
        <p className="text-xs text-respawn-muted mb-2">
          P{result.winner} wins! {result.finalScores.player1}-
          {result.finalScores.player2}
        </p>
        {emojiGrid.map((row, i) => (
          <div key={i} className="leading-tight">
            {row}
          </div>
        ))}
        <p className="text-[10px] text-respawn-muted mt-2">
          {(result.totalPot / 1e9).toFixed(2)} SOL &middot;{" "}
          {result.totalTurns} turns
        </p>
      </div>

      {/* Copy text button */}
      <button
        type="button"
        onClick={() => {
          navigator.clipboard.writeText(shareText);
        }}
        className="mt-3 w-full py-2 rounded-lg text-xs font-medium bg-respawn-dark border border-respawn-dark-border text-respawn-muted hover:text-white hover:border-respawn-neon/20 transition-all"
      >
        Copy Result Text
      </button>
    </div>
  );
}
