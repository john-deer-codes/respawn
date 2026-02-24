use bolt_lang::*;

declare_id!("6jQ9kg1QNPnJtLk2mtvJ7epDK73XSmZxkCC6PTrzLu43");

/// 8x8 grid for territory capture.
/// Each cell stores: 0 = empty, 1 = player 1, 2 = player 2.
#[component]
pub struct GridState {
    /// Flattened 8x8 grid (64 cells). 0=empty, 1=player1, 2=player2
    pub cells: [u8; 64],
    /// Territory count for player 1
    pub p1_territory: u8,
    /// Territory count for player 2
    pub p2_territory: u8,
}

impl Default for GridState {
    fn default() -> Self {
        Self::new(GridStateInit {
            cells: [0u8; 64],
            p1_territory: 0,
            p2_territory: 0,
        })
    }
}
