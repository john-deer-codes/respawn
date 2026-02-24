use bolt_lang::*;
use game_config::GameConfig;
use grid_state::GridState;
use player_state::PlayerState;

declare_id!("Hxuh6UjBqnSpdGK74bf4MUjpaS8RRdd5XiMGGEhikKuc");

const GRID_SIZE: usize = 8;

#[error_code]
pub enum ClaimCellError {
    #[msg("Game is not active.")]
    GameNotActive,
    #[msg("Not your turn.")]
    NotYourTurn,
    #[msg("Player is not in this game.")]
    NotInGame,
    #[msg("Cell coordinates out of bounds.")]
    OutOfBounds,
    #[msg("Cell is already owned by you.")]
    AlreadyOwned,
    #[msg("Cell is not empty and not adjacent to your territory.")]
    InvalidCapture,
    #[msg("Game time has expired.")]
    TimeExpired,
}

#[system]
pub mod claim_cell {

    pub fn execute(ctx: Context<Components>, args: Args) -> Result<Components> {
        let grid = &mut ctx.accounts.grid_state;
        let players = &mut ctx.accounts.player_state;
        let config = &mut ctx.accounts.game_config;
        let authority = *ctx.accounts.authority.key;

        // Validate game is active
        require!(config.status == 1, ClaimCellError::GameNotActive);

        // Check time hasn't expired
        let clock = Clock::get()?;
        if config.start_time > 0 {
            let elapsed = clock.unix_timestamp - config.start_time;
            require!(elapsed < config.time_limit as i64, ClaimCellError::TimeExpired);
        }

        // Determine which player
        let player_num: u8 = if players.player1 == Some(authority) {
            1
        } else if players.player2 == Some(authority) {
            2
        } else {
            return Err(ClaimCellError::NotInGame.into());
        };

        // Check it's this player's turn
        require!(players.current_turn == player_num, ClaimCellError::NotYourTurn);

        // Validate coordinates
        let row = args.row as usize;
        let col = args.col as usize;
        require!(row < GRID_SIZE && col < GRID_SIZE, ClaimCellError::OutOfBounds);

        let idx = row * GRID_SIZE + col;
        let cell_val = grid.cells[idx];

        // Cell must be empty OR an opponent cell adjacent to your territory
        require!(cell_val != player_num, ClaimCellError::AlreadyOwned);

        let opponent = if player_num == 1 { 2u8 } else { 1u8 };

        if cell_val == opponent {
            // Capturing opponent cell: must be adjacent to own territory
            require!(
                has_adjacent_owned(grid, row, col, player_num),
                ClaimCellError::InvalidCapture
            );
        }
        // Empty cells (0) can be claimed freely

        // Claim the cell
        grid.cells[idx] = player_num;

        // Capture adjacent opponent cells (flip mechanic)
        capture_adjacent(grid, row, col, player_num, opponent);

        // Recalculate territory counts
        recalculate_territory(grid);

        // Update move count and advance turn
        if player_num == 1 {
            players.p1_moves += 1;
        } else {
            players.p2_moves += 1;
        }
        players.current_turn = opponent;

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
        row: u8,
        col: u8,
    }
}

/// Check if a cell has an adjacent cell owned by the given player
fn has_adjacent_owned(grid: &Account<GridState>, row: usize, col: usize, player: u8) -> bool {
    let neighbors = get_neighbors(row, col);
    for (nr, nc) in neighbors {
        let nidx = nr * GRID_SIZE + nc;
        if grid.cells[nidx] == player {
            return true;
        }
    }
    false
}

/// Capture adjacent opponent cells (one level of flipping)
fn capture_adjacent(
    grid: &mut Account<GridState>,
    row: usize,
    col: usize,
    player: u8,
    opponent: u8,
) {
    let neighbors = get_neighbors(row, col);
    for (nr, nc) in neighbors {
        let nidx = nr * GRID_SIZE + nc;
        if grid.cells[nidx] == opponent {
            // Only flip if the opponent cell is "sandwiched" — has another player cell adjacent
            // For simpler gameplay, flip all adjacent opponent cells
            grid.cells[nidx] = player;
        }
    }
}

/// Get valid neighboring cell coordinates (4-directional)
fn get_neighbors(row: usize, col: usize) -> Vec<(usize, usize)> {
    let mut neighbors = Vec::new();
    if row > 0 {
        neighbors.push((row - 1, col));
    }
    if row < GRID_SIZE - 1 {
        neighbors.push((row + 1, col));
    }
    if col > 0 {
        neighbors.push((row, col - 1));
    }
    if col < GRID_SIZE - 1 {
        neighbors.push((row, col + 1));
    }
    neighbors
}

/// Recalculate territory counts from the grid
fn recalculate_territory(grid: &mut Account<GridState>) {
    let mut p1 = 0u8;
    let mut p2 = 0u8;
    for &cell in grid.cells.iter() {
        match cell {
            1 => p1 += 1,
            2 => p2 += 1,
            _ => {}
        }
    }
    grid.p1_territory = p1;
    grid.p2_territory = p2;
}
