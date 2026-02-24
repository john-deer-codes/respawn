/**
 * Type declarations for @magicblock-labs/bolt-sdk.
 *
 * The published package (v0.1.12) re-exports from `src/` paths that don't
 * ship in the npm tarball, causing TypeScript to fail to resolve exported
 * members like AddEntity, InitializeComponent, ApplySystem, etc.
 *
 * This declaration file manually types the exports we use.
 */
declare module "@magicblock-labs/bolt-sdk" {
  import type { PublicKey, Connection, TransactionInstruction, Transaction, AccountMeta } from "@solana/web3.js";
  import type BN from "bn.js";

  // ---- PDA helpers ----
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

  export function FindComponentPda(params: {
    componentId: PublicKey;
    entity: PublicKey;
    seed?: string;
  }): PublicKey;

  export function FindRegistryPda(params: {
    programId?: PublicKey;
  }): PublicKey;

  export function SerializeArgs(args?: unknown): Buffer;

  // ---- World transactions ----
  export function InitializeNewWorld(params: {
    payer: PublicKey;
    connection: Connection;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
    worldPda: PublicKey;
    worldId: BN;
  }>;

  export function AddEntity(params: {
    payer: PublicKey;
    world: PublicKey;
    seed?: Uint8Array;
    connection: Connection;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
    entityPda: PublicKey;
  }>;

  export function InitializeComponent(params: {
    payer: PublicKey;
    entity: PublicKey;
    componentId: PublicKey;
    seed?: string;
    authority?: PublicKey;
    anchorRemainingAccounts?: AccountMeta[];
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
    componentPda: PublicKey;
  }>;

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
    extraAccounts?: AccountMeta[];
    args?: object;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
  }>;

  export function Apply(params: {
    authority: PublicKey;
    boltSystem: PublicKey;
    boltComponent: PublicKey;
    componentProgram: PublicKey;
    world: PublicKey;
    anchorRemainingAccounts?: AccountMeta[];
    args: Uint8Array;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
  }>;

  export function ApproveSystem(params: {
    authority: PublicKey;
    systemToApprove: PublicKey;
    world: PublicKey;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
  }>;

  export function RemoveSystem(params: {
    authority: PublicKey;
    systemToRemove: PublicKey;
    world: PublicKey;
  }): Promise<{
    instruction: TransactionInstruction;
    transaction: Transaction;
  }>;

  // ---- Delegation ----
  export const DELEGATION_PROGRAM_ID: PublicKey;

  // ---- Re-exported from Anchor ----
  export const anchor: unknown;
  export const SYSVAR_INSTRUCTIONS_PUBKEY: PublicKey;
}
