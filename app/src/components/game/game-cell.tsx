"use client";

import React from "react";
import type { CellOwner } from "@/lib/types";

interface GameCellProps {
  owner: CellOwner;
  index: number;
  onClick?: (index: number) => void;
  isLastCaptured?: boolean;
  disabled?: boolean;
}

export function GameCell({
  owner,
  index,
  onClick,
  isLastCaptured = false,
  disabled = false,
}: GameCellProps) {
  const handleClick = () => {
    if (!disabled && onClick) {
      onClick(index);
    }
  };

  const baseClasses =
    "aspect-square rounded-sm border transition-all duration-150 relative";

  const ownerClasses: Record<CellOwner, string> = {
    0: `${baseClasses} bg-respawn-dark-lighter border-respawn-dark-border/50 ${
      !disabled
        ? "cursor-pointer hover:border-white/20 hover:scale-105 hover:bg-respawn-dark-lighter/80"
        : "cursor-default"
    }`,
    1: `${baseClasses} bg-respawn-neon/70 border-respawn-neon/40 shadow-[inset_0_0_8px_rgba(57,255,20,0.3)] cursor-default`,
    2: `${baseClasses} bg-respawn-purple/70 border-respawn-purple/40 shadow-[inset_0_0_8px_rgba(153,69,255,0.3)] cursor-default`,
  };

  return (
    <button
      type="button"
      className={`${ownerClasses[owner]} ${
        isLastCaptured ? "animate-pulse-capture ring-2 ring-white/40" : ""
      }`}
      onClick={handleClick}
      disabled={disabled || owner !== 0}
      aria-label={`Cell ${index}, ${
        owner === 0 ? "empty" : `Player ${owner}`
      }`}
    >
      {/* Inner glow effect for owned cells */}
      {owner !== 0 && (
        <div
          className={`absolute inset-0.5 rounded-sm ${
            owner === 1
              ? "bg-gradient-to-br from-respawn-neon/20 to-transparent"
              : "bg-gradient-to-br from-respawn-purple/20 to-transparent"
          }`}
        />
      )}

      {/* Hover indicator for empty cells */}
      {owner === 0 && !disabled && (
        <div className="absolute inset-0 rounded-sm bg-white/0 hover:bg-white/5 transition-colors" />
      )}
    </button>
  );
}
