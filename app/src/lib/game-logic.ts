import type {
  GridState,
  CellPosition,
  CellOwner,
  GameResult,
} from "@/lib/types";
import { GRID_SIZE, GRID_CELLS } from "@/lib/constants";

// ---------------------------------------------------------------------------
// Territory Calculation
// ---------------------------------------------------------------------------

/**
 * Count how many cells each player owns on the grid.
 */
export function calculateTerritory(grid: GridState): {
  p1: number;
  p2: number;
} {
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 1) p1++;
    else if (grid[i] === 2) p2++;
  }
  return { p1, p2 };
}

// ---------------------------------------------------------------------------
// Adjacency
// ---------------------------------------------------------------------------

/**
 * Return the orthogonally adjacent cell positions for a given (row, col).
 * Only returns positions within bounds.
 */
export function getAdjacentCells(row: number, col: number): CellPosition[] {
  const deltas: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const result: CellPosition[] = [];
  for (const [dr, dc] of deltas) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE) {
      result.push({ row: nr, col: nc });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Move Validation
// ---------------------------------------------------------------------------

/**
 * Check whether placing a piece at (row, col) is a legal move for the given
 * player.
 *
 * Rules:
 * - The cell must be empty (0).
 * - On the player's first move the cell can be anywhere.
 * - On subsequent moves the cell must be orthogonally adjacent to at least one
 *   of the player's existing cells.
 */
export function isValidMove(
  grid: GridState,
  row: number,
  col: number,
  player: 1 | 2
): boolean {
  // Bounds check
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return false;

  const index = row * GRID_SIZE + col;

  // Cell must be empty
  if (grid[index] !== 0) return false;

  // If the player has no cells yet, any empty cell is valid
  const playerHasCells = grid.some((c) => c === player);
  if (!playerHasCells) return true;

  // Must be adjacent to at least one existing cell owned by this player
  const neighbors = getAdjacentCells(row, col);
  return neighbors.some((n) => grid[n.row * GRID_SIZE + n.col] === player);
}

// ---------------------------------------------------------------------------
// Capture Simulation
// ---------------------------------------------------------------------------

/**
 * Simulate placing a cell for `player` at (row, col) and performing
 * captures. A capture occurs when an opponent cell becomes surrounded
 * on all four orthogonal sides by the current player's cells.
 *
 * Returns a new grid with the placement and any captures applied.
 */
export function simulateCapture(
  grid: GridState,
  row: number,
  col: number,
  player: 1 | 2
): GridState {
  const newGrid = [...grid] as GridState;
  const index = row * GRID_SIZE + col;
  newGrid[index] = player as CellOwner;

  const opponent: CellOwner = player === 1 ? 2 : 1;

  // Check all neighbors of the placed cell for opponent cells that are now
  // surrounded (all their orthogonal neighbors belong to `player`).
  const neighbors = getAdjacentCells(row, col);
  for (const n of neighbors) {
    const ni = n.row * GRID_SIZE + n.col;
    if (newGrid[ni] !== opponent) continue;

    const oppNeighbors = getAdjacentCells(n.row, n.col);
    const surrounded = oppNeighbors.every((on) => {
      const oni = on.row * GRID_SIZE + on.col;
      return newGrid[oni] === player;
    });
    if (surrounded) {
      // Captured -- flip to the current player
      newGrid[ni] = player as CellOwner;
    }
  }

  return newGrid;
}

// ---------------------------------------------------------------------------
// Timer / Game-Over
// ---------------------------------------------------------------------------

/**
 * Determine whether the game has ended based on the start time and time limit.
 * @param startTime  Unix timestamp (seconds) when the game started.
 * @param timeLimit  Duration of the game in seconds.
 */
export function isGameOver(startTime: number, timeLimit: number): boolean {
  const now = Math.floor(Date.now() / 1000);
  return now >= startTime + timeLimit;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/**
 * Shorten an entity PDA (base58 string) to the first 8 characters for display.
 */
export function formatGameId(entityPda: string): string {
  return entityPda.slice(0, 8);
}

// ---------------------------------------------------------------------------
// Emoji Grid (Wordle-style share text)
// ---------------------------------------------------------------------------

/**
 * Build a Wordle-style emoji grid string from a final grid state.
 * Player 1 = green square, Player 2 = purple square, empty = black square.
 */
export function buildEmojiGrid(grid: GridState): string {
  const emojiMap: Record<CellOwner, string> = {
    0: "\u2B1B", // black square
    1: "\uD83D\uDFE9", // green square
    2: "\uD83D\uDFEA", // purple square
  };

  const rows: string[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    let row = "";
    for (let c = 0; c < GRID_SIZE; c++) {
      row += emojiMap[grid[r * GRID_SIZE + c]];
    }
    rows.push(row);
  }
  return rows.join("\n");
}

/**
 * Build the full shareable text for a finished game result.
 */
export function buildShareText(result: GameResult): string {
  const emojiGrid = buildEmojiGrid(result.finalGrid);
  const potSol = (result.totalPot / 1_000_000_000).toFixed(2);
  const winner =
    result.winner === 1 ? "Player 1" : "Player 2";
  const score = `${result.finalScores.player1}-${result.finalScores.player2}`;

  return [
    `RESPAWN #${formatGameId(result.gameId)}`,
    `${winner} wins ${score} | ${potSol} SOL pot`,
    `${result.totalTurns} turns in ${result.duration}s`,
    "",
    emojiGrid,
    "",
    "Play at respawn.gg",
  ].join("\n");
}
