"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface GameTimerProps {
  totalSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  onExpire?: () => void;
}

export function GameTimer({
  totalSeconds,
  remainingSeconds: initialRemaining,
  isRunning,
  onExpire,
}: GameTimerProps) {
  const [remaining, setRemaining] = useState(initialRemaining);
  const expireFiredRef = React.useRef(false);

  useEffect(() => {
    setRemaining(initialRemaining);
    if (initialRemaining > 0) {
      expireFiredRef.current = false;
    }
  }, [initialRemaining]);

  useEffect(() => {
    if (!isRunning || remaining <= 0) return;

    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, remaining]);

  // Fire onExpire callback once when timer reaches 0
  useEffect(() => {
    if (remaining <= 0 && isRunning && onExpire && !expireFiredRef.current) {
      expireFiredRef.current = true;
      onExpire();
    }
  }, [remaining, isRunning, onExpire]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const progress = totalSeconds > 0 ? remaining / totalSeconds : 0;
  const isLow = remaining <= 15;
  const isExpired = remaining <= 0;

  return (
    <div className="card-dark flex flex-col items-center justify-center py-3">
      <Clock
        className={`w-4 h-4 mb-1 ${
          isExpired
            ? "text-respawn-danger"
            : isLow
              ? "text-respawn-warning animate-pulse"
              : "text-respawn-muted"
        }`}
      />

      {/* Time display */}
      <div
        className={`font-mono text-2xl font-bold tracking-wider ${
          isExpired
            ? "text-respawn-danger"
            : isLow
              ? "text-respawn-warning"
              : "text-white"
        }`}
      >
        {minutes}:{String(seconds).padStart(2, "0")}
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-[100px] h-1 bg-respawn-dark rounded-full mt-2 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${
            isExpired
              ? "bg-respawn-danger"
              : isLow
                ? "bg-respawn-warning"
                : "bg-respawn-neon"
          }`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      {isExpired && (
        <span className="text-[10px] text-respawn-danger mt-1 font-semibold uppercase">
          Time&apos;s up
        </span>
      )}
    </div>
  );
}
