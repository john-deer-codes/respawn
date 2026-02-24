"use client";

import React from "react";
import { Grid3X3 } from "lucide-react";

interface GameScoreProps {
  label: string;
  score: number;
  total: number;
  color: "neon" | "purple";
}

export function GameScore({ label, score, total, color }: GameScoreProps) {
  const percentage = total > 0 ? (score / total) * 100 : 0;

  const colorClasses = {
    neon: {
      text: "text-respawn-neon",
      bg: "bg-respawn-neon",
      icon: "text-respawn-neon",
      badge: "bg-respawn-neon/10 border-respawn-neon/20",
    },
    purple: {
      text: "text-respawn-purple",
      bg: "bg-respawn-purple",
      icon: "text-respawn-purple",
      badge: "bg-respawn-purple/10 border-respawn-purple/20",
    },
  };

  const c = colorClasses[color];

  return (
    <div className="card-dark flex flex-col items-center justify-center py-3">
      <Grid3X3 className={`w-4 h-4 mb-1 ${c.icon}`} />

      {/* Score number */}
      <div className={`font-mono text-2xl font-bold ${c.text}`}>{score}</div>

      {/* Label */}
      <span className="text-[10px] text-respawn-muted uppercase tracking-wider mt-0.5">
        {label}
      </span>

      {/* Percentage bar */}
      <div className="w-full max-w-[100px] h-1 bg-respawn-dark rounded-full mt-2 overflow-hidden">
        <div
          className={`h-full ${c.bg} rounded-full transition-all duration-500`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      <span className="text-[10px] text-respawn-muted font-mono mt-1">
        {percentage.toFixed(0)}%
      </span>
    </div>
  );
}
