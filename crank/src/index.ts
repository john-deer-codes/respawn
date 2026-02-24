import "dotenv/config";

import { Keypair } from "@solana/web3.js";
import {
  loadCrankKeypair,
  createBaseConnection,
  PREDICTIONS_PROGRAM_ID,
  END_GAME_SYSTEM_ID,
  GAME_CONFIG_COMPONENT_ID,
  RPC_ENDPOINT,
  MAGICBLOCK_RPC,
  POLL_INTERVAL_MS,
} from "./config";
import { GameWatcher, TrackedGame } from "./game-watcher";
import { PredictionResolver } from "./prediction-resolver";
import { TimerEnforcer } from "./timer-enforcer";

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

export function log(msg: string): void {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${msg}`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  log("========================================");
  log("  RESPAWN Crank Service");
  log("========================================");

  // Load keypair
  let crankKeypair: Keypair;
  try {
    crankKeypair = loadCrankKeypair();
    log(`Crank authority: ${crankKeypair.publicKey.toBase58()}`);
  } catch (err: any) {
    log(`ERROR: Failed to load crank keypair: ${err.message}`);
    log("Set CRANK_KEYPAIR_PATH to a valid Solana keypair JSON file.");
    process.exit(1);
  }

  // Create connection
  const connection = createBaseConnection();
  log(`Base RPC:      ${RPC_ENDPOINT}`);
  log(`Ephemeral RPC: ${MAGICBLOCK_RPC}`);
  log(`Poll interval: ${POLL_INTERVAL_MS}ms`);
  log(`Predictions:   ${PREDICTIONS_PROGRAM_ID.toBase58()}`);
  log(`GameConfig:    ${GAME_CONFIG_COMPONENT_ID.toBase58()}`);
  log(`EndGame:       ${END_GAME_SYSTEM_ID.toBase58()}`);

  // Check crank balance
  try {
    const balance = await connection.getBalance(crankKeypair.publicKey);
    const solBalance = balance / 1e9;
    log(`Crank balance: ${solBalance.toFixed(4)} SOL`);

    if (solBalance < 0.01) {
      log("WARNING: Crank balance is low! Transactions may fail.");
    }
  } catch (err: any) {
    log(`WARNING: Could not fetch balance: ${err.message}`);
  }

  // Initialize resolver
  const resolver = new PredictionResolver(connection, crankKeypair);

  // Initialize game watcher
  const watcher = new GameWatcher(
    connection,
    // onGameFinished: resolve predictions
    async (game: TrackedGame) => {
      log(`Game finished callback: ${game.configPubkey.toBase58()}`);
      try {
        const success = await resolver.resolveGame(game);
        if (success) {
          log(
            `Prediction resolution complete for ${game.configPubkey.toBase58()}`
          );
        } else {
          log(
            `Prediction resolution FAILED for ${game.configPubkey.toBase58()} -- will retry`
          );
        }
      } catch (err: any) {
        log(`Resolution error: ${err.message}`);
      }
    },
    // onGameExpired: log it (timer enforcer handles the actual ending)
    (game: TrackedGame) => {
      log(`Game expired: ${game.configPubkey.toBase58()}`);
    }
  );

  // Initialize timer enforcer
  const enforcer = new TimerEnforcer(
    connection,
    crankKeypair,
    watcher,
    resolver
  );

  // Start all services
  await watcher.start();
  enforcer.start();

  log("----------------------------------------");
  log("Crank is running. Press Ctrl+C to stop.");
  log("----------------------------------------");

  // Graceful shutdown
  const shutdown = () => {
    log("Shutting down...");
    watcher.stop();
    enforcer.stop();
    log("Crank stopped.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Keep the process alive
  await new Promise(() => {});
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

main().catch((err) => {
  log(`FATAL: ${err.message}`);
  console.error(err);
  process.exit(1);
});
