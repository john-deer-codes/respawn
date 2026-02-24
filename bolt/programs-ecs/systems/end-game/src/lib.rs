use bolt_lang::*;
use game_config::GameConfig;
use grid_state::GridState;
use player_state::PlayerState;

declare_id!("AWMriDEw4GykJLEpxTk92j9PLLYN7XRuxukLfBRDSz2Y");

#[error_code]
pub enum EndGameError {
    #[msg("Game is not active.")]
    GameNotActive,
    #[msg("Game time has not expired yet.")]
    TimeNotExpired,
    #[msg("Game is already finished.")]
    AlreadyFinished,
}

#[system]
pub mod end_game {

    pub fn execute(ctx: Context<Components>, _args: Vec<u8>) -> Result<Components> {
        let grid = &mut ctx.accounts.grid_state;
        let config = &mut ctx.accounts.game_config;
        let _players = &mut ctx.accounts.player_state;

        // Validate game can end
        require!(config.status == 1, EndGameError::GameNotActive);

        // Check time has expired (anyone can call this after timer runs out)
        let clock = Clock::get()?;
        if config.start_time > 0 {
            let elapsed = clock.unix_timestamp - config.start_time;
            require!(
                elapsed >= config.time_limit as i64,
                EndGameError::TimeNotExpired
            );
        }

        // Determine winner by territory count
        if grid.p1_territory > grid.p2_territory {
            config.winner = 1;
        } else if grid.p2_territory > grid.p1_territory {
            config.winner = 2;
        } else {
            config.winner = 3; // draw
        }

        config.status = 2; // finished

        Ok(ctx.accounts)
    }

    #[system_input]
    pub struct Components {
        pub grid_state: GridState,
        pub player_state: PlayerState,
        pub game_config: GameConfig,
    }
}
