use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::errors::RespawnError;
use crate::state::{escrow_status, GameEscrow};

#[derive(Accounts)]
pub struct MatchWager<'info> {
    /// The opponent matching the wager.
    #[account(mut)]
    pub opponent: Signer<'info>,

    /// The BOLT game entity (must match the one stored in the escrow).
    /// CHECK: Validated by the escrow PDA seeds.
    pub game_entity: UncheckedAccount<'info>,

    /// The existing escrow PDA.
    #[account(
        mut,
        seeds = [GameEscrow::SEED_PREFIX, game_entity.key().as_ref()],
        bump = escrow.bump,
        constraint = escrow.game_entity == game_entity.key(),
    )]
    pub escrow: Account<'info, GameEscrow>,

    pub system_program: Program<'info, System>,
}

/// Opponent matches the creator's wager, depositing the same amount.
pub fn handler(ctx: Context<MatchWager>) -> Result<()> {
    require!(
        ctx.accounts.escrow.status == escrow_status::OPEN,
        RespawnError::EscrowNotOpen
    );
    require!(
        ctx.accounts.opponent.key() != ctx.accounts.escrow.creator,
        RespawnError::CreatorCannotMatch
    );

    let wager = ctx.accounts.escrow.wager_lamports;

    // Transfer matching wager from opponent into escrow PDA.
    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.opponent.to_account_info(),
                to: ctx.accounts.escrow.to_account_info(),
            },
        ),
        wager,
    )?;

    let escrow = &mut ctx.accounts.escrow;
    escrow.opponent = Some(ctx.accounts.opponent.key());
    escrow.status = escrow_status::MATCHED;

    msg!(
        "Wager matched: opponent={}, wager={} lamports",
        ctx.accounts.opponent.key(),
        wager
    );

    Ok(())
}
