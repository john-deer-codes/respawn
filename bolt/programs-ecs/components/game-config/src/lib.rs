use bolt_lang::*;

declare_id!("9gUrZhL9RAg9pDbQAyNGvQ1S2wG4KBH5Ezk7jKuvzWxP");

#[component]
pub struct GameConfig {
    /// Wager amount in lamports
    pub wager_lamports: u64,
    /// Game time limit in seconds
    pub time_limit: u16,
    /// Unix timestamp when game started
    pub start_time: i64,
    /// Game status: 0=waiting, 1=active, 2=finished, 3=cancelled
    pub status: u8,
    /// Winner: 0=none, 1=player1, 2=player2, 3=draw
    pub winner: u8,
    /// Reference to the escrow PDA on mainnet
    pub escrow: Option<Pubkey>,
}

impl Default for GameConfig {
    fn default() -> Self {
        Self::new(GameConfigInit {
            wager_lamports: 0,
            time_limit: 120, // 2 minutes default
            start_time: 0,
            status: 0,
            winner: 0,
            escrow: None,
        })
    }
}
