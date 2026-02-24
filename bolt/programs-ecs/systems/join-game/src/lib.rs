use bolt_lang::*;
use game_config::GameConfig;
use player_state::PlayerState;

declare_id!("CcTekApWR1ctP6osmu2TNCSfg1FV9fKDVzzs3tgVUdHu");

#[error_code]
pub enum JoinGameError {
    #[msg("Game is not in waiting state.")]
    GameNotWaiting,
    #[msg("Game is already full.")]
    GameFull,
    #[msg("Cannot join your own game.")]
    CannotJoinOwnGame,
}

#[system]
pub mod join_game {

    pub fn execute(ctx: Context<Components>, _args: Vec<u8>) -> Result<Components> {
        let config = &mut ctx.accounts.game_config;
        let players = &mut ctx.accounts.player_state;
        let authority = *ctx.accounts.authority.key;

        // Validate game is waiting for a player
        require!(config.status == 0, JoinGameError::GameNotWaiting);
        require!(players.player2.is_none(), JoinGameError::GameFull);
        require!(
            players.player1 != Some(authority),
            JoinGameError::CannotJoinOwnGame
        );

        // Register player 2
        players.player2 = Some(authority);

        // Start the game
        config.status = 1; // active

        // Set start time using Clock
        let clock = Clock::get()?;
        config.start_time = clock.unix_timestamp;

        Ok(ctx.accounts)
    }

    #[system_input]
    pub struct Components {
        pub player_state: PlayerState,
        pub game_config: GameConfig,
    }
}
