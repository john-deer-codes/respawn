import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SolanaProvider } from "@/providers/solana-provider";
import { NavWallet } from "@/components/nav-wallet";
import { ErrorBoundary } from "@/components/error-boundary";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "RESPAWN | Territory Capture on Solana",
  description:
    "Territory capture. Real stakes. On-chain. A real-time PvP strategy game built with BOLT ECS on Solana.",
  keywords: [
    "Solana",
    "RESPAWN",
    "territory capture",
    "blockchain game",
    "PvP",
    "BOLT ECS",
    "MagicBlock",
    "on-chain gaming",
  ],
  openGraph: {
    title: "RESPAWN | Territory Capture on Solana",
    description: "Territory capture. Real stakes. On-chain.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RESPAWN",
    description: "Territory capture. Real stakes. On-chain.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${mono.variable} font-sans min-h-screen`}
      >
        <SolanaProvider>
          {/* Scanline overlay for retro effect */}
          <div className="fixed inset-0 scanline-overlay z-50 pointer-events-none" />

          {/* Nav bar */}
          <nav className="fixed top-0 left-0 right-0 z-40 border-b border-respawn-dark-border bg-respawn-dark/80 backdrop-blur-md">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between h-16">
                {/* Logo */}
                <a href="/" className="flex items-center gap-2 group">
                  <div className="w-8 h-8 rounded bg-respawn-neon/20 border border-respawn-neon/40 flex items-center justify-center group-hover:shadow-neon transition-shadow">
                    <span className="text-respawn-neon font-bold text-sm">
                      R
                    </span>
                  </div>
                  <span className="text-lg font-bold tracking-wider text-white">
                    RESP
                    <span className="text-respawn-neon">AWN</span>
                  </span>
                </a>

                {/* Nav links */}
                <div className="hidden sm:flex items-center gap-6 text-sm">
                  <a
                    href="/"
                    className="text-respawn-muted hover:text-respawn-neon transition-colors"
                  >
                    Lobby
                  </a>
                  <a
                    href="/create"
                    className="text-respawn-muted hover:text-respawn-neon transition-colors"
                  >
                    Create Game
                  </a>
                </div>

                {/* Wallet connect button */}
                <NavWallet />
              </div>
            </div>
          </nav>

          {/* Main content */}
          <main className="pt-16 min-h-screen">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>

          {/* Footer */}
          <footer className="border-t border-respawn-dark-border py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-respawn-muted text-sm">
              <p>
                Built on{" "}
                <span className="gradient-neon-purple bg-clip-text text-transparent font-medium">
                  Solana
                </span>{" "}
                with BOLT ECS &amp; MagicBlock
              </p>
              <p className="mt-1 text-xs">
                RESPAWN &mdash; Graveyard Hackathon 2025
              </p>
            </div>
          </footer>
        </SolanaProvider>
      </body>
    </html>
  );
}
