use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::errors::RespawnError;
use crate::state::{escrow_status, GameEscrow};

#[derive(Accounts)]
pub struct CreateGameEscrow<'info> {
    /// The player creating the escrow and depositing the wager.
    #[account(mut)]
    pub creator: Signer<'info>,

    /// The BOLT game entity this escrow is associated with.
    /// CHECK: We only store its pubkey; no data is read/written.
    pub game_entity: UncheckedAccount<'info>,

    /// The escrow PDA that will hold the wager SOL.
    #[account(
        init,
        payer = creator,
        space = 8 + GameEscrow::INIT_SPACE,
        seeds = [GameEscrow::SEED_PREFIX, game_entity.key().as_ref()],
        bump,
    )]
    pub escrow: Account<'info, GameEscrow>,

    pub system_program: Program<'info, System>,
}

/// Creates a new game escrow and transfers the wager from the creator into the
/// escrow PDA's lamport balance (rent-exempt + wager).
pub fn handler(ctx: Context<CreateGameEscrow>, wager_lamports: u64) -> Result<()> {
    require!(wager_lamports > 0, RespawnError::ZeroWager);

    // Transfer wager SOL from creator into the escrow PDA first (before mutable borrow).
    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.creator.to_account_info(),
                to: ctx.accounts.escrow.to_account_info(),
            },
        ),
        wager_lamports,
    )?;

    let creator_key = ctx.accounts.creator.key();
    let game_entity_key = ctx.accounts.game_entity.key();

    let escrow = &mut ctx.accounts.escrow;
    escrow.creator = creator_key;
    escrow.opponent = None;
    escrow.wager_lamports = wager_lamports;
    escrow.game_entity = game_entity_key;
    escrow.status = escrow_status::OPEN;
    escrow.winner = 0;
    escrow.bump = ctx.bumps.escrow;

    msg!(
        "Escrow created: creator={}, wager={} lamports, game={}",
        creator_key,
        wager_lamports,
        game_entity_key
    );

    Ok(())
}
