use anchor_lang::prelude::*;

/// Status constants for GameEscrow.
pub mod escrow_status {
    /// Waiting for an opponent to match the wager.
    pub const OPEN: u8 = 0;
    /// Both players have deposited; game is live.
    pub const MATCHED: u8 = 1;
    /// Game has been resolved and payouts settled.
    pub const RESOLVED: u8 = 2;
    /// Creator cancelled before anyone matched.
    pub const CANCELLED: u8 = 3;
}

/// Winner constants shared across escrow and prediction pool.
pub mod winner {
    pub const NONE: u8 = 0;
    pub const CREATOR: u8 = 1; // also "Player 1"
    pub const OPPONENT: u8 = 2; // also "Player 2"
    pub const DRAW: u8 = 3;
}

/// Holds the wager SOL for a head-to-head match.
///
/// PDA seeds: `["escrow", game_entity.key()]`
#[account]
#[derive(InitSpace)]
pub struct GameEscrow {
    /// The player who created the escrow and deposited first.
    pub creator: Pubkey,

    /// The opponent who matched the wager (None while status == Open).
    pub opponent: Option<Pubkey>,

    /// Wager amount each player deposits (in lamports).
    pub wager_lamports: u64,

    /// The BOLT entity pubkey that this escrow is tied to.
    pub game_entity: Pubkey,

    /// Current status (see `escrow_status` constants).
    pub status: u8,

    /// Winner once resolved (see `winner` constants).
    pub winner: u8,

    /// PDA bump seed.
    pub bump: u8,
}

impl GameEscrow {
    /// Seed prefix used for PDA derivation.
    pub const SEED_PREFIX: &'static [u8] = b"escrow";
}
