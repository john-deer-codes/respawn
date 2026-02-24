"use client";

import React from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

export function NavWallet() {
  return (
    <WalletMultiButton className="!bg-respawn-neon/10 !border !border-respawn-neon/30 !text-respawn-neon !font-semibold !rounded-lg !text-sm !h-9 !px-4 hover:!bg-respawn-neon/20 hover:!shadow-neon !transition-all" />
  );
}
