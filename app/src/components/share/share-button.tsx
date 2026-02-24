"use client";

import React, { useState } from "react";
import { Share2, Link, Check, Twitter } from "lucide-react";
import { APP_URL } from "@/lib/constants";
import type { GameResult } from "@/lib/types";

interface ShareButtonProps {
  gameId: string;
  result: GameResult;
}

export function ShareButton({ gameId, result }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  const blinkUrl = `${APP_URL}/game/${gameId}`;
  const shareText = `I just ${result.winner === 1 ? "won" : "played"} a RESPAWN match! ${result.finalScores.player1}-${result.finalScores.player2} on an 8x8 grid. Think you can beat me?`;

  const handleCopyBlink = async () => {
    await navigator.clipboard.writeText(blinkUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTwitter = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(blinkUrl)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="relative flex-1">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="btn-neon w-full flex items-center justify-center gap-2 text-sm"
      >
        <Share2 className="w-4 h-4" />
        Share
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 card-dark shadow-lg z-10 animate-fade-in">
          <div className="space-y-2">
            {/* Copy Blink URL */}
            <button
              type="button"
              onClick={handleCopyBlink}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm hover:bg-respawn-dark transition-colors text-left"
            >
              {copied ? (
                <Check className="w-4 h-4 text-respawn-neon" />
              ) : (
                <Link className="w-4 h-4 text-respawn-muted" />
              )}
              <div>
                <p className="font-medium text-xs">
                  {copied ? "Copied!" : "Copy Blink URL"}
                </p>
                <p className="text-[10px] text-respawn-muted truncate max-w-[200px]">
                  {blinkUrl}
                </p>
              </div>
            </button>

            {/* Share to Twitter */}
            <button
              type="button"
              onClick={handleTwitter}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm hover:bg-respawn-dark transition-colors text-left"
            >
              <Twitter className="w-4 h-4 text-respawn-muted" />
              <div>
                <p className="font-medium text-xs">Share on Twitter</p>
                <p className="text-[10px] text-respawn-muted">
                  Post your result
                </p>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
