use anchor_lang::prelude::*;

/// Aggregate pool for crowd predictions on a game outcome.
///
/// PDA seeds: `["prediction_pool", game_entity.key()]`
#[account]
#[derive(InitSpace)]
pub struct PredictionPool {
    /// The BOLT entity pubkey this pool tracks.
    pub game_entity: Pubkey,

    /// Total lamports staked on Player 1 winning.
    pub total_staked_p1: u64,

    /// Total lamports staked on Player 2 winning.
    pub total_staked_p2: u64,

    /// Number of individual predictions placed.
    pub num_predictions: u32,

    /// Whether the pool has been resolved.
    pub resolved: bool,

    /// Winner once resolved (1 = P1, 2 = P2, 0 = unresolved).
    pub winner: u8,

    /// PDA bump seed.
    pub bump: u8,
}

impl PredictionPool {
    /// Seed prefix used for PDA derivation.
    pub const SEED_PREFIX: &'static [u8] = b"prediction_pool";
}
