"use client";

import React from "react";
import { Swords, Zap, Trophy, Globe, ArrowRight } from "lucide-react";
import { GameList } from "@/components/lobby/game-list";

// Deterministic hero grid pattern (avoids SSR/CSR hydration mismatch from Math.random)
const HERO_GRID: string[] = (() => {
  const cells: string[] = [];
  for (let i = 0; i < 64; i++) {
    // Simple hash: use cell index to create a fixed pattern
    const v = ((i * 7 + 13) * 31) % 100;
    if (v > 70) cells.push("bg-respawn-neon/40");
    else if (v > 55) cells.push("bg-respawn-purple/40");
    else cells.push("bg-respawn-dark-lighter");
  }
  return cells;
})();

export default function HomePage() {
  return (
    <div className="flex flex-col">
      {/* ----------------------------------------------------------------- */}
      {/* Hero Section                                                       */}
      {/* ----------------------------------------------------------------- */}
      <section className="relative flex flex-col items-center justify-center text-center px-4 py-24 sm:py-32 overflow-hidden">
        {/* Background glow orbs */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-respawn-neon/5 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 right-1/4 w-[400px] h-[400px] rounded-full bg-respawn-purple/5 blur-[100px] pointer-events-none" />

        {/* Badge */}
        <div className="badge-neon mb-6 animate-fade-in">
          <Zap className="w-3 h-3 mr-1" />
          Built on Solana &middot; Powered by BOLT ECS
        </div>

        {/* Title */}
        <h1 className="text-6xl sm:text-8xl font-black tracking-tighter animate-slide-up">
          RESP
          <span className="text-respawn-neon text-glow-neon animate-flicker">
            AWN
          </span>
        </h1>

        {/* Tagline */}
        <p className="mt-4 text-lg sm:text-xl text-respawn-muted max-w-xl animate-slide-up">
          Territory capture. Real stakes.{" "}
          <span className="text-white font-medium">On-chain.</span>
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 mt-10 animate-slide-up">
          <a href="/create" className="btn-neon flex items-center gap-2">
            <Swords className="w-5 h-5" />
            Create Game
          </a>
          <a href="#games" className="btn-neon-outline flex items-center gap-2">
            <Globe className="w-5 h-5" />
            Browse Games
          </a>
        </div>

        {/* Mini grid preview (deterministic pattern to avoid hydration mismatch) */}
        <div className="mt-16 grid grid-cols-8 gap-1 opacity-30">
          {HERO_GRID.map((bg, i) => (
            <div
              key={i}
              className={`w-3 h-3 sm:w-4 sm:h-4 rounded-sm ${bg}`}
            />
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* Active Games                                                       */}
      {/* ----------------------------------------------------------------- */}
      <section
        id="games"
        className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16"
      >
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-2xl font-bold">
            Active <span className="text-respawn-neon">Games</span>
          </h2>
          <a
            href="/create"
            className="text-sm text-respawn-neon hover:underline flex items-center gap-1"
          >
            Create new <ArrowRight className="w-4 h-4" />
          </a>
        </div>
        <GameList />
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* How It Works                                                       */}
      {/* ----------------------------------------------------------------- */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16">
        <h2 className="text-2xl font-bold text-center mb-12">
          How It <span className="text-respawn-neon">Works</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Step 1 */}
          <div className="card-dark text-center group hover:border-respawn-neon/30 transition-all">
            <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-respawn-neon/10 border border-respawn-neon/20 flex items-center justify-center group-hover:shadow-neon transition-shadow">
              <Swords className="w-7 h-7 text-respawn-neon" />
            </div>
            <h3 className="text-lg font-semibold mb-2">1. Create or Join</h3>
            <p className="text-respawn-muted text-sm">
              Stake SOL and create a game, or join an open match. Each game is
              an 8&times;8 territory grid with a time limit.
            </p>
          </div>

          {/* Step 2 */}
          <div className="card-dark text-center group hover:border-respawn-purple/30 transition-all">
            <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-respawn-purple/10 border border-respawn-purple/20 flex items-center justify-center group-hover:shadow-purple transition-shadow">
              <Zap className="w-7 h-7 text-respawn-purple" />
            </div>
            <h3 className="text-lg font-semibold mb-2">2. Capture Territory</h3>
            <p className="text-respawn-muted text-sm">
              Take turns claiming cells on the grid. Surround enemy territory to
              flip it. Every move is processed on-chain in real-time via BOLT
              ECS.
            </p>
          </div>

          {/* Step 3 */}
          <div className="card-dark text-center group hover:border-respawn-neon/30 transition-all">
            <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-respawn-neon/10 border border-respawn-neon/20 flex items-center justify-center group-hover:shadow-neon transition-shadow">
              <Trophy className="w-7 h-7 text-respawn-neon" />
            </div>
            <h3 className="text-lg font-semibold mb-2">3. Win the Pot</h3>
            <p className="text-respawn-muted text-sm">
              When time runs out, the player with the most territory wins the
              staked SOL. Share your result as a Blink for others to challenge
              you.
            </p>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* Predictions Teaser                                                 */}
      {/* ----------------------------------------------------------------- */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 mb-8">
        <div className="card-dark border-dashed border-respawn-purple/30 text-center py-12">
          <h3 className="text-xl font-bold mb-2">
            Spectator{" "}
            <span className="text-respawn-purple">Predictions</span>
          </h3>
          <p className="text-respawn-muted text-sm max-w-md mx-auto mb-6">
            Watch live games and stake on the outcome. Predict the winner and
            earn a share of the pari-mutuel prediction pool.
          </p>
          <a href="#games" className="btn-purple-outline text-sm inline-flex items-center gap-2">
            Browse Games <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
