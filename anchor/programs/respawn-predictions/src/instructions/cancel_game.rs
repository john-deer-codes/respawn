use anchor_lang::prelude::*;

use crate::errors::RespawnError;
use crate::state::{escrow_status, GameEscrow};

#[derive(Accounts)]
pub struct CancelGame<'info> {
    /// The creator who originally deposited the wager.
    #[account(
        mut,
        constraint = creator.key() == escrow.creator @ RespawnError::UnauthorizedCancel,
    )]
    pub creator: Signer<'info>,

    /// The BOLT game entity.
    /// CHECK: Validated by PDA seeds.
    pub game_entity: UncheckedAccount<'info>,

    /// The escrow PDA to cancel and close.
    #[account(
        mut,
        seeds = [GameEscrow::SEED_PREFIX, game_entity.key().as_ref()],
        bump = escrow.bump,
        close = creator,
    )]
    pub escrow: Account<'info, GameEscrow>,

    pub system_program: Program<'info, System>,
}

/// Cancels an open escrow before an opponent matches. The creator's wager
/// (plus rent) is returned and the escrow account is closed.
pub fn handler(ctx: Context<CancelGame>) -> Result<()> {
    let escrow = &ctx.accounts.escrow;

    require!(
        escrow.status == escrow_status::OPEN,
        RespawnError::CannotCancelMatchedGame
    );

    // The `close = creator` attribute in the account macro handles
    // transferring all lamports (wager + rent) back to the creator and
    // zeroing the account data. We just need to log.

    msg!(
        "Game cancelled: escrow for game={} closed, funds returned to creator={}",
        escrow.game_entity,
        escrow.creator
    );

    Ok(())
}
