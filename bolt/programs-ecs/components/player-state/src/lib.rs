use bolt_lang::*;

declare_id!("AYqBLushrT81JRaLT2w965aT9TBQmkEhWjQPLLKN6UKq");

#[component]
#[derive(Default)]
pub struct PlayerState {
    /// Player 1 public key (game creator)
    pub player1: Option<Pubkey>,
    /// Player 2 public key (challenger)
    pub player2: Option<Pubkey>,
    /// Whose turn it is: 1 or 2
    pub current_turn: u8,
    /// Total moves made by player 1
    pub p1_moves: u8,
    /// Total moves made by player 2
    pub p2_moves: u8,
}
