use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::errors::RespawnError;
use crate::state::{Prediction, PredictionPool};

#[derive(Accounts)]
pub struct PlacePrediction<'info> {
    /// The user placing the prediction.
    #[account(mut)]
    pub predictor: Signer<'info>,

    /// The prediction pool to stake into.
    #[account(
        mut,
        seeds = [PredictionPool::SEED_PREFIX, pool.game_entity.as_ref()],
        bump = pool.bump,
    )]
    pub pool: Account<'info, PredictionPool>,

    /// The individual prediction PDA (one per user per pool).
    #[account(
        init,
        payer = predictor,
        space = 8 + Prediction::INIT_SPACE,
        seeds = [
            Prediction::SEED_PREFIX,
            pool.key().as_ref(),
            predictor.key().as_ref(),
        ],
        bump,
    )]
    pub prediction: Account<'info, Prediction>,

    pub system_program: Program<'info, System>,
}

/// Place a prediction on a game outcome. The user stakes SOL on either
/// Player 1 or Player 2. SOL is transferred into the pool PDA.
pub fn handler(
    ctx: Context<PlacePrediction>,
    predicted_winner: u8,
    amount: u64,
) -> Result<()> {
    require!(
        predicted_winner == 1 || predicted_winner == 2,
        RespawnError::InvalidPredictedWinner
    );
    require!(amount > 0, RespawnError::ZeroStake);
    require!(!ctx.accounts.pool.resolved, RespawnError::PoolAlreadyResolved);

    // Transfer stake from predictor into the pool PDA.
    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.predictor.to_account_info(),
                to: ctx.accounts.pool.to_account_info(),
            },
        ),
        amount,
    )?;

    // Update pool tallies.
    let pool = &mut ctx.accounts.pool;
    if predicted_winner == 1 {
        pool.total_staked_p1 = pool
            .total_staked_p1
            .checked_add(amount)
            .ok_or(RespawnError::Overflow)?;
    } else {
        pool.total_staked_p2 = pool
            .total_staked_p2
            .checked_add(amount)
            .ok_or(RespawnError::Overflow)?;
    }
    pool.num_predictions = pool
        .num_predictions
        .checked_add(1)
        .ok_or(RespawnError::Overflow)?;

    // Initialise the prediction account.
    let prediction = &mut ctx.accounts.prediction;
    prediction.predictor = ctx.accounts.predictor.key();
    prediction.pool = ctx.accounts.pool.key();
    prediction.predicted_winner = predicted_winner;
    prediction.amount = amount;
    prediction.claimed = false;
    prediction.bump = ctx.bumps.prediction;

    msg!(
        "Prediction placed: predictor={}, side={}, amount={} lamports",
        prediction.predictor,
        predicted_winner,
        amount
    );

    Ok(())
}
