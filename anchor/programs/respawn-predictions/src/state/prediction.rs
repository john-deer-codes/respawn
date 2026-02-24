use anchor_lang::prelude::*;

/// An individual user's prediction on a game outcome.
///
/// PDA seeds: `["prediction", pool.key(), predictor.key()]`
#[account]
#[derive(InitSpace)]
pub struct Prediction {
    /// The wallet that placed this prediction.
    pub predictor: Pubkey,

    /// The prediction pool this belongs to.
    pub pool: Pubkey,

    /// Which player the predictor thinks will win (1 or 2).
    pub predicted_winner: u8,

    /// Lamports staked on this prediction.
    pub amount: u64,

    /// Whether the predictor has already claimed winnings.
    pub claimed: bool,

    /// PDA bump seed.
    pub bump: u8,
}

impl Prediction {
    /// Seed prefix used for PDA derivation.
    pub const SEED_PREFIX: &'static [u8] = b"prediction";
}
