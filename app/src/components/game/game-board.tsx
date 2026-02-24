"use client";

import React from "react";
import { GameCell } from "./game-cell";
import type { GridState } from "@/lib/types";
import { GRID_SIZE } from "@/lib/constants";

interface GameBoardProps {
  grid: GridState;
  onCellClick?: (index: number) => void;
  lastCapturedIndex?: number | null;
  disabled?: boolean;
}

export function GameBoard({
  grid,
  onCellClick,
  lastCapturedIndex = null,
  disabled = false,
}: GameBoardProps) {
  return (
    <div className="relative">
      {/* Outer glow border */}
      <div className="absolute -inset-1 rounded-xl bg-gradient-to-br from-respawn-neon/10 via-transparent to-respawn-purple/10 blur-sm pointer-events-none" />

      {/* Board container */}
      <div className="relative card-dark p-3 sm:p-4">
        {/* Grid */}
        <div
          className="grid gap-1 sm:gap-1.5"
          style={{
            gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
          }}
        >
          {grid.map((cell, index) => (
            <GameCell
              key={index}
              owner={cell}
              index={index}
              onClick={onCellClick}
              isLastCaptured={lastCapturedIndex === index}
              disabled={disabled}
            />
          ))}
        </div>

        {/* Row labels (1-8) */}
        <div className="absolute left-0 top-3 sm:top-4 bottom-3 sm:bottom-4 -ml-5 flex flex-col justify-around pointer-events-none">
          {Array.from({ length: GRID_SIZE }, (_, i) => (
            <span
              key={i}
              className="text-[10px] text-respawn-muted/40 font-mono"
            >
              {i + 1}
            </span>
          ))}
        </div>

        {/* Column labels (A-H) */}
        <div className="flex justify-around -mb-1 mt-2 pointer-events-none">
          {Array.from({ length: GRID_SIZE }, (_, i) => (
            <span
              key={i}
              className="text-[10px] text-respawn-muted/40 font-mono"
            >
              {String.fromCharCode(65 + i)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
