"use client";

import React from "react";
import { ShieldPlus, Wallet } from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { CreateGameForm } from "@/components/lobby/create-game-form";

export default function CreatePage() {
  const { connected } = useWallet();

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
      {/* Header */}
      <div className="text-center mb-10">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-respawn-neon/10 border border-respawn-neon/20 flex items-center justify-center">
          <ShieldPlus className="w-8 h-8 text-respawn-neon" />
        </div>
        <h1 className="text-3xl font-bold">
          Create <span className="text-respawn-neon">Game</span>
        </h1>
        <p className="text-respawn-muted mt-2 text-sm">
          Set your wager and time limit, then wait for an opponent.
        </p>
      </div>

      {/* Wallet not connected state */}
      {!connected ? (
        <div className="card-dark text-center py-12">
          <Wallet className="w-12 h-12 mx-auto text-respawn-muted mb-4" />
          <h3 className="text-lg font-semibold mb-2">
            Connect Your Wallet
          </h3>
          <p className="text-respawn-muted text-sm mb-6 max-w-sm mx-auto">
            You need to connect a Solana wallet to create a game and stake SOL.
          </p>
          <div className="flex justify-center">
            <WalletMultiButton className="!bg-respawn-neon !text-respawn-dark !font-semibold !rounded-lg hover:!shadow-neon-lg !transition-all" />
          </div>
        </div>
      ) : (
        <CreateGameForm />
      )}
    </div>
  );
}
