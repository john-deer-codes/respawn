use anchor_lang::prelude::*;

pub mod errors;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("48BoYvaU8Qy78HpUaJmnJMmEwAPtDroh1MciWLdpY2ig");

#[program]
pub mod respawn_predictions {
    use super::*;

    /// Create a new game escrow. The creator deposits `wager_lamports` into the
    /// escrow PDA. An opponent can later match this wager.
    pub fn create_game_escrow(
        ctx: Context<CreateGameEscrow>,
        wager_lamports: u64,
    ) -> Result<()> {
        instructions::create_game_escrow::handler(ctx, wager_lamports)
    }

    /// Match an existing open escrow. The opponent deposits the same wager
    /// amount, moving the escrow to Matched status.
    pub fn match_wager(ctx: Context<MatchWager>) -> Result<()> {
        instructions::match_wager::handler(ctx)
    }

    /// Open a prediction pool for a game so spectators can place bets.
    pub fn create_prediction_pool(ctx: Context<CreatePredictionPool>) -> Result<()> {
        instructions::create_prediction_pool::handler(ctx)
    }

    /// Stake SOL on a predicted winner (1 = Player 1, 2 = Player 2).
    pub fn place_prediction(
        ctx: Context<PlacePrediction>,
        predicted_winner: u8,
        amount: u64,
    ) -> Result<()> {
        instructions::place_prediction::handler(ctx, predicted_winner, amount)
    }

    /// Authority/crank resolves a game with the winner and settles the escrow.
    /// `game_winner`: 1 = creator/P1, 2 = opponent/P2, 3 = draw.
    pub fn resolve_game(ctx: Context<ResolveGame>, game_winner: u8) -> Result<()> {
        instructions::resolve_game::handler(ctx, game_winner)
    }

    /// After a pool is resolved, winning predictors withdraw their proportional
    /// share of the total prediction pool.
    pub fn claim_winnings(ctx: Context<ClaimWinnings>) -> Result<()> {
        instructions::claim_winnings::handler(ctx)
    }

    /// Cancel an open escrow before any opponent matches. Refunds the creator.
    pub fn cancel_game(ctx: Context<CancelGame>) -> Result<()> {
        instructions::cancel_game::handler(ctx)
    }
}
