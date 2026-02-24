use anchor_lang::prelude::*;

#[error_code]
pub enum RespawnError {
    // ── Escrow errors ───────────────────────────────────────────────
    #[msg("Wager amount must be greater than zero")]
    ZeroWager,

    #[msg("Game escrow is not in Open status")]
    EscrowNotOpen,

    #[msg("Game escrow is not in Matched status")]
    EscrowNotMatched,

    #[msg("Creator cannot match their own wager")]
    CreatorCannotMatch,

    #[msg("Only the creator can cancel an open escrow")]
    UnauthorizedCancel,

    #[msg("Escrow can only be cancelled while still open")]
    CannotCancelMatchedGame,

    // ── Prediction pool errors ──────────────────────────────────────
    #[msg("Prediction pool has already been resolved")]
    PoolAlreadyResolved,

    #[msg("Prediction pool is not yet resolved")]
    PoolNotResolved,

    #[msg("Predicted winner must be 1 (player 1) or 2 (player 2)")]
    InvalidPredictedWinner,

    #[msg("Stake amount must be greater than zero")]
    ZeroStake,

    // ── Resolution errors ───────────────────────────────────────────
    #[msg("Winner value must be 1 (creator/p1), 2 (opponent/p2), or 3 (draw)")]
    InvalidWinner,

    #[msg("Unauthorized: only the designated authority can resolve games")]
    UnauthorizedResolver,

    // ── Claim errors ────────────────────────────────────────────────
    #[msg("Winnings have already been claimed")]
    AlreadyClaimed,

    #[msg("Prediction was on the losing side; nothing to claim")]
    NothingToClaim,

    #[msg("Arithmetic overflow during payout calculation")]
    Overflow,
}
