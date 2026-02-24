import {
  Connection,
  PublicKey,
  AccountInfo,
  Keypair,
} from "@solana/web3.js";
import {
  GAME_CONFIG_COMPONENT_ID,
  MAGICBLOCK_RPC,
  POLL_INTERVAL_MS,
  createEphemeralConnection,
} from "./config";
import { log } from "./index";

// ---------------------------------------------------------------------------
// GameConfig on-chain layout (matches BOLT component)
// ---------------------------------------------------------------------------

/** Status constants matching the BOLT GameConfig component */
export const GAME_STATUS = {
  WAITING: 0,
  ACTIVE: 1,
  FINISHED: 2,
  CANCELLED: 3,
} as const;

/**
 * Parsed GameConfig data from the BOLT component account.
 * BOLT components have an 8-byte discriminator, then the fields.
 */
export interface ParsedGameConfig {
  wagerLamports: bigint;
  timeLimit: number; // u16
  startTime: bigint; // i64
  status: number; // u8
  winner: number; // u8
  escrow: PublicKey | null;
}

/**
 * Deserialize a GameConfig component account buffer.
 * Layout (after 8-byte Anchor discriminator):
 *   wager_lamports: u64  (8 bytes)
 *   time_limit:     u16  (2 bytes)
 *   start_time:     i64  (8 bytes)
 *   status:         u8   (1 byte)
 *   winner:         u8   (1 byte)
 *   escrow:         Option<Pubkey> (1 + 32 bytes)
 */
export function parseGameConfig(data: Buffer): ParsedGameConfig {
  // Skip 8-byte discriminator
  let offset = 8;

  const wagerLamports = data.readBigUInt64LE(offset);
  offset += 8;

  const timeLimit = data.readUInt16LE(offset);
  offset += 2;

  const startTime = data.readBigInt64LE(offset);
  offset += 8;

  const status = data.readUInt8(offset);
  offset += 1;

  const winner = data.readUInt8(offset);
  offset += 1;

  // Option<Pubkey>: 1 byte tag, then 32 bytes if present
  const hasEscrow = data.readUInt8(offset) === 1;
  offset += 1;

  let escrow: PublicKey | null = null;
  if (hasEscrow) {
    escrow = new PublicKey(data.subarray(offset, offset + 32));
  }

  return { wagerLamports, timeLimit, startTime, status, winner, escrow };
}

// ---------------------------------------------------------------------------
// Tracked game info
// ---------------------------------------------------------------------------

export interface TrackedGame {
  /** The BOLT entity pubkey for this game */
  entityPubkey: PublicKey;
  /** The component account pubkey (GameConfig PDA for the entity) */
  configPubkey: PublicKey;
  /** Latest parsed config */
  config: ParsedGameConfig;
  /** Whether we have already triggered resolution */
  resolveTriggered: boolean;
}

// ---------------------------------------------------------------------------
// GameWatcher
// ---------------------------------------------------------------------------

export type OnGameFinished = (game: TrackedGame) => void;
export type OnGameExpired = (game: TrackedGame) => void;

export class GameWatcher {
  private baseConnection: Connection;
  private ephemeralConnection: Connection;
  private trackedGames: Map<string, TrackedGame> = new Map();
  private subscriptionIds: Map<string, number> = new Map();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private onGameFinished: OnGameFinished;
  private onGameExpired: OnGameExpired;

  constructor(
    baseConnection: Connection,
    onGameFinished: OnGameFinished,
    onGameExpired: OnGameExpired
  ) {
    this.baseConnection = baseConnection;
    this.ephemeralConnection = createEphemeralConnection();
    this.onGameFinished = onGameFinished;
    this.onGameExpired = onGameExpired;
  }

  /** Start watching: set up polling and subscription listeners */
  async start(): Promise<void> {
    log("GameWatcher started");
    log(`  Polling interval: ${POLL_INTERVAL_MS}ms`);
    log(`  Ephemeral RPC: ${MAGICBLOCK_RPC}`);

    // Initial scan
    await this.pollForGames();

    // Periodic polling fallback
    this.pollTimer = setInterval(() => {
      this.pollForGames().catch((err) =>
        log(`Poll error: ${err.message}`)
      );
    }, POLL_INTERVAL_MS);
  }

  /** Stop all watchers and polling */
  stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    for (const [key, subId] of this.subscriptionIds.entries()) {
      try {
        this.ephemeralConnection.removeAccountChangeListener(subId);
      } catch {
        // ignore
      }
      this.subscriptionIds.delete(key);
    }

    log("GameWatcher stopped");
  }

  /** Get all currently tracked games */
  getTrackedGames(): TrackedGame[] {
    return Array.from(this.trackedGames.values());
  }

  /** Get active (status=1) games */
  getActiveGames(): TrackedGame[] {
    return this.getTrackedGames().filter(
      (g) => g.config.status === GAME_STATUS.ACTIVE
    );
  }

  // -----------------------------------------------------------------------
  // Polling
  // -----------------------------------------------------------------------

  /**
   * Poll for GameConfig accounts. Uses getProgramAccounts on the
   * GameConfig component program to find all game config PDAs.
   *
   * We check both the base layer and the ephemeral rollup since games
   * may be delegated to MagicBlock during active play.
   */
  private async pollForGames(): Promise<void> {
    try {
      // Fetch from ephemeral layer first (where active games live)
      await this.fetchAndProcessAccounts(this.ephemeralConnection, "ephemeral");
    } catch (err: any) {
      log(`Ephemeral poll failed (non-fatal): ${err.message}`);
    }

    try {
      // Also check base layer for finished/undelegated games
      await this.fetchAndProcessAccounts(this.baseConnection, "base");
    } catch (err: any) {
      log(`Base poll failed (non-fatal): ${err.message}`);
    }
  }

  private async fetchAndProcessAccounts(
    connection: Connection,
    label: string
  ): Promise<void> {
    const accounts = await connection.getProgramAccounts(
      GAME_CONFIG_COMPONENT_ID,
      {
        commitment: "confirmed",
      }
    );

    for (const { pubkey, account } of accounts) {
      this.processAccountUpdate(pubkey, account, label);
    }
  }

  // -----------------------------------------------------------------------
  // Account processing
  // -----------------------------------------------------------------------

  private processAccountUpdate(
    pubkey: PublicKey,
    accountInfo: AccountInfo<Buffer>,
    source: string
  ): void {
    try {
      const config = parseGameConfig(accountInfo.data);
      const key = pubkey.toBase58();

      const existing = this.trackedGames.get(key);

      // Update or insert
      const tracked: TrackedGame = {
        entityPubkey: pubkey, // The component PDA -- entity derived from seeds
        configPubkey: pubkey,
        config,
        resolveTriggered: existing?.resolveTriggered ?? false,
      };

      this.trackedGames.set(key, tracked);

      // Subscribe to real-time changes if we haven't already
      if (!this.subscriptionIds.has(key)) {
        this.subscribeToAccount(pubkey);
      }

      // Check if game just finished
      if (
        config.status === GAME_STATUS.FINISHED &&
        !tracked.resolveTriggered
      ) {
        log(
          `[${source}] Game finished detected: ${key} | winner=${config.winner}`
        );
        tracked.resolveTriggered = true;
        this.trackedGames.set(key, tracked);
        this.onGameFinished(tracked);
      }
    } catch (err: any) {
      // Ignore accounts that don't parse as GameConfig (wrong discriminator etc.)
    }
  }

  // -----------------------------------------------------------------------
  // Real-time subscription
  // -----------------------------------------------------------------------

  private subscribeToAccount(pubkey: PublicKey): void {
    const key = pubkey.toBase58();

    try {
      const subId = this.ephemeralConnection.onAccountChange(
        pubkey,
        (accountInfo) => {
          this.processAccountUpdate(pubkey, accountInfo, "ws");
        },
        "confirmed"
      );
      this.subscriptionIds.set(key, subId);
    } catch (err: any) {
      log(`Failed to subscribe to ${key}: ${err.message}`);
    }
  }

  /**
   * Manually track a game by its component account pubkey.
   * Useful when you know a specific game entity to watch.
   */
  async trackGame(configPubkey: PublicKey): Promise<void> {
    const key = configPubkey.toBase58();
    if (this.trackedGames.has(key)) return;

    try {
      const info = await this.ephemeralConnection.getAccountInfo(
        configPubkey,
        "confirmed"
      );
      if (info) {
        this.processAccountUpdate(configPubkey, info, "manual");
      }
    } catch (err: any) {
      log(`Failed to fetch account for tracking: ${err.message}`);
    }
  }
}
