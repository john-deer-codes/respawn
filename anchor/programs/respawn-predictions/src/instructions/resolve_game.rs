use anchor_lang::prelude::*;

use crate::errors::RespawnError;
use crate::state::{escrow_status, winner, GameEscrow, PredictionPool};

#[derive(Accounts)]
pub struct ResolveGame<'info> {
    /// The authority or crank that is allowed to resolve the game.
    /// In production this should be constrained to a known authority pubkey
    /// or a program-derived crank. For the hackathon we accept any signer
    /// and rely on off-chain access control.
    #[account(mut)]
    pub authority: Signer<'info>,

    /// The BOLT game entity.
    /// CHECK: Validated by PDA seeds.
    pub game_entity: UncheckedAccount<'info>,

    /// The creator of the escrow, receives payout on win or draw.
    /// CHECK: Only used for lamport transfer.
    #[account(
        mut,
        constraint = creator.key() == escrow.creator,
    )]
    pub creator: UncheckedAccount<'info>,

    /// The opponent, receives payout on win or draw.
    /// CHECK: Only used for lamport transfer.
    #[account(mut)]
    pub opponent: UncheckedAccount<'info>,

    /// Game escrow holding the wager funds.
    #[account(
        mut,
        seeds = [GameEscrow::SEED_PREFIX, game_entity.key().as_ref()],
        bump = escrow.bump,
    )]
    pub escrow: Account<'info, GameEscrow>,

    /// The prediction pool for this game (optional -- may not exist if no one
    /// created one). If provided, it gets marked as resolved.
    #[account(
        mut,
        seeds = [PredictionPool::SEED_PREFIX, game_entity.key().as_ref()],
        bump = pool.bump,
    )]
    pub pool: Option<Account<'info, PredictionPool>>,

    pub system_program: Program<'info, System>,
}

/// Resolves the game: settles the escrow wager between creator and opponent,
/// and marks the prediction pool as resolved so winners can claim.
///
/// `game_winner`: 1 = creator wins, 2 = opponent wins, 3 = draw.
pub fn handler(ctx: Context<ResolveGame>, game_winner: u8) -> Result<()> {
    require!(
        game_winner >= 1 && game_winner <= 3,
        RespawnError::InvalidWinner
    );

    require!(
        ctx.accounts.escrow.status == escrow_status::MATCHED,
        RespawnError::EscrowNotMatched
    );

    // Validate opponent matches.
    if let Some(opp) = ctx.accounts.escrow.opponent {
        require!(
            ctx.accounts.opponent.key() == opp,
            RespawnError::UnauthorizedResolver
        );
    }

    // Read values before mutable borrow
    let wager = ctx.accounts.escrow.wager_lamports;
    let total_pot = wager
        .checked_mul(2)
        .ok_or(RespawnError::Overflow)?;
    let game_entity_key = ctx.accounts.escrow.game_entity;

    // ── Settle escrow ──────────────────────────────────────────────
    let escrow_info = ctx.accounts.escrow.to_account_info();

    match game_winner {
        winner::CREATOR => {
            transfer_lamports_from_pda(
                &escrow_info,
                &ctx.accounts.creator.to_account_info(),
                total_pot,
            )?;
        }
        winner::OPPONENT => {
            transfer_lamports_from_pda(
                &escrow_info,
                &ctx.accounts.opponent.to_account_info(),
                total_pot,
            )?;
        }
        winner::DRAW => {
            transfer_lamports_from_pda(
                &escrow_info,
                &ctx.accounts.creator.to_account_info(),
                wager,
            )?;
            transfer_lamports_from_pda(
                &escrow_info,
                &ctx.accounts.opponent.to_account_info(),
                wager,
            )?;
        }
        _ => unreachable!(),
    }

    // Mutably update escrow state
    let escrow = &mut ctx.accounts.escrow;
    escrow.status = escrow_status::RESOLVED;
    escrow.winner = game_winner;

    // ── Mark prediction pool resolved ──────────────────────────────
    if let Some(pool) = &mut ctx.accounts.pool {
        pool.resolved = true;
        pool.winner = game_winner;
    }

    msg!(
        "Game resolved: game={}, winner={}",
        game_entity_key,
        game_winner
    );

    Ok(())
}

/// Helper: transfer lamports out of a PDA by directly adjusting lamport
/// balances (the PDA is the owner of its own lamports).
fn transfer_lamports_from_pda(
    from: &AccountInfo,
    to: &AccountInfo,
    amount: u64,
) -> Result<()> {
    **from.try_borrow_mut_lamports()? = from
        .lamports()
        .checked_sub(amount)
        .ok_or(RespawnError::Overflow)?;
    **to.try_borrow_mut_lamports()? = to
        .lamports()
        .checked_add(amount)
        .ok_or(RespawnError::Overflow)?;
    Ok(())
}
