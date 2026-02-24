/**
 * Initialize BOLT World on localnet.
 *
 * Usage:
 *   npx ts-node --esm scripts/init-world.ts
 *   # or
 *   npx tsx scripts/init-world.ts
 *
 * Prerequisites:
 *   - Local validator running with world.so loaded
 *   - ~/.config/solana/id.json exists with funded keypair
 */

import {
  Connection,
  Keypair,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";
import {
  InitializeNewWorld,
  FindWorldPda,
} from "@magicblock-labs/bolt-sdk";
import fs from "fs";
import path from "path";

const RPC_URL = process.env.RPC_URL ?? "http://localhost:8899";
const KEYPAIR_PATH =
  process.env.KEYPAIR_PATH ??
  path.join(process.env.HOME ?? "~", ".config/solana/id.json");

async function main() {
  console.log("Initializing BOLT World...");
  console.log("RPC:", RPC_URL);

  // Load payer keypair
  const keypairData = JSON.parse(fs.readFileSync(KEYPAIR_PATH, "utf-8"));
  const payer = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  console.log("Payer:", payer.publicKey.toBase58());

  const connection = new Connection(RPC_URL, "confirmed");

  // Check balance
  const balance = await connection.getBalance(payer.publicKey);
  console.log("Balance:", balance / 1e9, "SOL");

  if (balance < 0.01 * 1e9) {
    console.error("Insufficient balance. Need at least 0.01 SOL.");
    process.exit(1);
  }

  // Check if world already exists
  const worldPda = FindWorldPda({ worldId: new BN(0) });
  const existing = await connection.getAccountInfo(worldPda);
  if (existing) {
    console.log("World already initialized at:", worldPda.toBase58());
    console.log("World ID: 0");
    return;
  }

  // Initialize new world
  const { instruction } = await InitializeNewWorld({
    payer: payer.publicKey,
    connection,
  });

  const tx = new Transaction().add(instruction);
  const sig = await sendAndConfirmTransaction(connection, tx, [payer]);

  console.log("World initialized!");
  console.log("World PDA:", worldPda.toBase58());
  console.log("World ID: 0");
  console.log("Transaction:", sig);
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
