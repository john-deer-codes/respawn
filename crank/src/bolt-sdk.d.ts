/**
 * Type declarations for @magicblock-labs/bolt-sdk.
 *
 * The published package (v0.1.12) has broken type exports.
 * This declaration file types the subset the crank uses.
 */
declare module "@magicblock-labs/bolt-sdk" {
  import type { PublicKey, TransactionInstruction, Transaction } from "@solana/web3.js";
  import type BN from "bn.js";

  export function FindWorldPda(params: {
    worldId: BN;
    programId?: PublicKey;
  }): PublicKey;

  export function FindEntityPda(params: {
    worldId: BN;
    entityId: BN;
    seed?: Uint8Array;
    programId?: PublicKey;
  }): PublicKey;

  export function ApplySystem(params: {
    authority: PublicKey;
    systemId: PublicKey;
    entities: Array<{
      entity: PublicKey;
      components: Array<{
        componentId: PublicKey;
        seed?: string;
      }>;
    }>;
    world: PublicKey;
    args?: object;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
  }>;
}
