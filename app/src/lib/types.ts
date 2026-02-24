// ---------------------------------------------------------------------------
// Cell & Grid
// ---------------------------------------------------------------------------

/** 0 = empty, 1 = player 1, 2 = player 2 */
export type CellOwner = 0 | 1 | 2;

/** Flat array of 64 cells representing the 8x8 board */
export type GridState = CellOwner[];

/** Coordinates within the 8x8 grid */
export interface CellPosition {
  row: number;
  col: number;
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export type GameStatus =
  | "waiting" // waiting for opponent
  | "active" // game in progress
  | "finished" // game over
  | "expired"; // timed out with no opponent

export interface GameState {
  gameId: string;
  player1: string; // base58 public key
  player2: string | null;
  grid: GridState;
  currentTurn: 1 | 2;
  turnCount: number;
  wagerLamports: number;
  timeLimitSeconds: number;
  startedAt: number | null; // unix timestamp
  lastMoveAt: number | null;
  status: GameStatus;
  winner: 1 | 2 | null;
  scores: {
    player1: number;
    player2: number;
  };
}

export interface GameListItem {
  gameId: string;
  player1: string;
  player2: string | null;
  wagerLamports: number;
  timeLimitSeconds: number;
  status: GameStatus;
  scores: {
    player1: number;
    player2: number;
  };
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Predictions / Wagers
// ---------------------------------------------------------------------------

export type PredictionSide = 1 | 2;

export interface Prediction {
  predictor: string; // base58 public key
  gameId: string;
  side: PredictionSide;
  stakeLamports: number;
  timestamp: number;
}

export interface PredictionPool {
  gameId: string;
  totalStakedPlayer1: number;
  totalStakedPlayer2: number;
  predictorCount: number;
  resolved: boolean;
  winningSide: PredictionSide | null;
}

export interface PredictionOdds {
  player1Odds: number; // e.g. 1.5
  player2Odds: number; // e.g. 2.8
  player1Percentage: number; // e.g. 65
  player2Percentage: number; // e.g. 35
}

// ---------------------------------------------------------------------------
// Results / Sharing
// ---------------------------------------------------------------------------

export interface GameResult {
  gameId: string;
  winner: 1 | 2;
  winnerAddress: string;
  loserAddress: string;
  finalGrid: GridState;
  finalScores: {
    player1: number;
    player2: number;
  };
  totalPot: number; // lamports
  duration: number; // seconds
  totalTurns: number;
}

// ---------------------------------------------------------------------------
// Actions / Blinks
// ---------------------------------------------------------------------------

export interface BlinkAction {
  type: "join_game" | "predict" | "view_result";
  gameId: string;
  label: string;
  description: string;
  icon: string;
}

// ---------------------------------------------------------------------------
// UI State
// ---------------------------------------------------------------------------

export interface TimerState {
  remaining: number; // seconds remaining
  total: number; // total seconds
  isRunning: boolean;
  isExpired: boolean;
}
