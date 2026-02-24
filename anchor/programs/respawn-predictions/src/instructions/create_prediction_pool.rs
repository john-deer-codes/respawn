use anchor_lang::prelude::*;

use crate::state::PredictionPool;

#[derive(Accounts)]
pub struct CreatePredictionPool<'info> {
    /// The payer who initialises the pool (typically the game creator or a crank).
    #[account(mut)]
    pub payer: Signer<'info>,

    /// The BOLT game entity this prediction pool tracks.
    /// CHECK: We only store its pubkey.
    pub game_entity: UncheckedAccount<'info>,

    /// The prediction pool PDA.
    #[account(
        init,
        payer = payer,
        space = 8 + PredictionPool::INIT_SPACE,
        seeds = [PredictionPool::SEED_PREFIX, game_entity.key().as_ref()],
        bump,
    )]
    pub pool: Account<'info, PredictionPool>,

    pub system_program: Program<'info, System>,
}

/// Opens a new prediction pool for a game. Anyone can observe and place
/// predictions once the pool exists.
pub fn handler(ctx: Context<CreatePredictionPool>) -> Result<()> {
    let pool = &mut ctx.accounts.pool;
    pool.game_entity = ctx.accounts.game_entity.key();
    pool.total_staked_p1 = 0;
    pool.total_staked_p2 = 0;
    pool.num_predictions = 0;
    pool.resolved = false;
    pool.winner = 0;
    pool.bump = ctx.bumps.pool;

    msg!(
        "Prediction pool created for game={}",
        pool.game_entity
    );

    Ok(())
}
