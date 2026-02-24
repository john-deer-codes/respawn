use bolt_lang::*;
use game_config::GameConfig;
use grid_state::GridState;
use player_state::PlayerState;

declare_id!("8d5yvhrPF7X4wxgNvjLC7jhtX41dAsrN1GZVGMbpcuNc");

#[error_code]
pub enum InitGameError {
    #[msg("Invalid wager amount.")]
    InvalidWager,
    #[msg("Invalid time limit.")]
    InvalidTimeLimit,
}

#[system]
pub mod init_game {

    pub fn execute(ctx: Context<Components>, args: Args) -> Result<Components> {
        // Validate args
        require!(args.wager_lamports > 0, InitGameError::InvalidWager);
        require!(
            args.time_limit >= 30 && args.time_limit <= 600,
            InitGameError::InvalidTimeLimit
        );

        // Initialize grid — all cells empty
        let grid = &mut ctx.accounts.grid_state;
        grid.cells = [0u8; 64];
        grid.p1_territory = 0;
        grid.p2_territory = 0;

        // Register creator as player 1
        let players = &mut ctx.accounts.player_state;
        players.player1 = Some(*ctx.accounts.authority.key);
        players.player2 = None;
        players.current_turn = 1;
        players.p1_moves = 0;
        players.p2_moves = 0;

        // Set game config
        let config = &mut ctx.accounts.game_config;
        config.wager_lamports = args.wager_lamports;
        config.time_limit = args.time_limit;
        config.start_time = 0;
        config.status = 0; // waiting
        config.winner = 0;

        Ok(ctx.accounts)
    }

    #[system_input]
    pub struct Components {
        pub grid_state: GridState,
        pub player_state: PlayerState,
        pub game_config: GameConfig,
    }

    #[arguments]
    struct Args {
        wager_lamports: u64,
        time_limit: u16,
    }
}
