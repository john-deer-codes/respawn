use anchor_lang::prelude::*;

use crate::errors::RespawnError;
use crate::state::{Prediction, PredictionPool};

#[derive(Accounts)]
pub struct ClaimWinnings<'info> {
    /// The predictor claiming their share of the pool.
    #[account(mut)]
    pub predictor: Signer<'info>,

    /// The resolved prediction pool.
    #[account(
        mut,
        seeds = [PredictionPool::SEED_PREFIX, pool.game_entity.as_ref()],
        bump = pool.bump,
        constraint = pool.resolved @ RespawnError::PoolNotResolved,
    )]
    pub pool: Account<'info, PredictionPool>,

    /// The predictor's individual prediction account.
    #[account(
        mut,
        seeds = [
            Prediction::SEED_PREFIX,
            pool.key().as_ref(),
            predictor.key().as_ref(),
        ],
        bump = prediction.bump,
        constraint = prediction.predictor == predictor.key(),
        constraint = prediction.pool == pool.key(),
    )]
    pub prediction: Account<'info, Prediction>,

    pub system_program: Program<'info, System>,
}

/// After a prediction pool is resolved, winning predictors call this to
/// withdraw their proportional share of the total pool.
///
/// Payout formula (pari-mutuel):
///   payout = (user_stake / winning_side_total) * total_pool
///
/// If the result is a draw (winner == 3), everyone gets their stake back.
pub fn handler(ctx: Context<ClaimWinnings>) -> Result<()> {
    let prediction = &ctx.accounts.prediction;
    let pool = &ctx.accounts.pool;

    require!(!prediction.claimed, RespawnError::AlreadyClaimed);

    let pool_winner = pool.winner;
    let total_pool = pool
        .total_staked_p1
        .checked_add(pool.total_staked_p2)
        .ok_or(RespawnError::Overflow)?;

    let payout: u64 = if pool_winner == 3 {
        // Draw: everyone gets their stake back.
        prediction.amount
    } else if prediction.predicted_winner == pool_winner {
        // Winner side: proportional share of the entire pool.
        let winning_side_total = if pool_winner == 1 {
            pool.total_staked_p1
        } else {
            pool.total_staked_p2
        };

        // payout = (prediction.amount * total_pool) / winning_side_total
        // Use u128 intermediate to avoid overflow on large pools.
        let numerator = (prediction.amount as u128)
            .checked_mul(total_pool as u128)
            .ok_or(RespawnError::Overflow)?;
        let result = numerator
            .checked_div(winning_side_total as u128)
            .ok_or(RespawnError::Overflow)?;

        u64::try_from(result).map_err(|_| RespawnError::Overflow)?
    } else {
        // Losing side: nothing to claim.
        return err!(RespawnError::NothingToClaim);
    };

    // Transfer lamports from pool PDA to predictor.
    let pool_info = ctx.accounts.pool.to_account_info();
    let predictor_info = ctx.accounts.predictor.to_account_info();

    **pool_info.try_borrow_mut_lamports()? = pool_info
        .lamports()
        .checked_sub(payout)
        .ok_or(RespawnError::Overflow)?;
    **predictor_info.try_borrow_mut_lamports()? = predictor_info
        .lamports()
        .checked_add(payout)
        .ok_or(RespawnError::Overflow)?;

    // Mark as claimed.
    let prediction_mut = &mut ctx.accounts.prediction;
    prediction_mut.claimed = true;

    msg!(
        "Winnings claimed: predictor={}, payout={} lamports",
        prediction_mut.predictor,
        payout
    );

    Ok(())
}
