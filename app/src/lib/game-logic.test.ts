import { describe, it, expect, vi, afterEach } from "vitest";
import type { GridState, CellOwner, GameResult } from "@/lib/types";
import { GRID_SIZE, GRID_CELLS } from "@/lib/constants";
import {
  calculateTerritory,
  getAdjacentCells,
  isValidMove,
  simulateCapture,
  isGameOver,
  formatGameId,
  buildEmojiGrid,
  buildShareText,
} from "@/lib/game-logic";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Create a fresh empty 64-cell grid. */
function emptyGrid(): GridState {
  return new Array(GRID_CELLS).fill(0) as GridState;
}

/** Set a cell on the grid (mutates). */
function setCell(grid: GridState, row: number, col: number, val: CellOwner) {
  grid[row * GRID_SIZE + col] = val;
}

// ---------------------------------------------------------------------------
// calculateTerritory
// ---------------------------------------------------------------------------

describe("calculateTerritory", () => {
  it("returns 0/0 for an empty grid", () => {
    const result = calculateTerritory(emptyGrid());
    expect(result).toEqual({ p1: 0, p2: 0 });
  });

  it("counts player 1 cells correctly", () => {
    const grid = emptyGrid();
    setCell(grid, 0, 0, 1);
    setCell(grid, 0, 1, 1);
    setCell(grid, 3, 4, 1);
    const result = calculateTerritory(grid);
    expect(result).toEqual({ p1: 3, p2: 0 });
  });

  it("counts player 2 cells correctly", () => {
    const grid = emptyGrid();
    setCell(grid, 7, 7, 2);
    setCell(grid, 7, 6, 2);
    const result = calculateTerritory(grid);
    expect(result).toEqual({ p1: 0, p2: 2 });
  });

  it("counts mixed ownership correctly", () => {
    const grid = emptyGrid();
    setCell(grid, 0, 0, 1);
    setCell(grid, 0, 1, 1);
    setCell(grid, 0, 2, 2);
    setCell(grid, 1, 0, 2);
    setCell(grid, 1, 1, 2);
    const result = calculateTerritory(grid);
    expect(result).toEqual({ p1: 2, p2: 3 });
  });

  it("handles a completely full grid", () => {
    const grid: GridState = [];
    for (let i = 0; i < GRID_CELLS; i++) {
      grid.push(i < 32 ? 1 : 2);
    }
    const result = calculateTerritory(grid);
    expect(result).toEqual({ p1: 32, p2: 32 });
  });
});

// ---------------------------------------------------------------------------
// getAdjacentCells
// ---------------------------------------------------------------------------

describe("getAdjacentCells", () => {
  it("returns 4 neighbors for a center cell", () => {
    const adj = getAdjacentCells(4, 4);
    expect(adj).toHaveLength(4);
    expect(adj).toContainEqual({ row: 3, col: 4 });
    expect(adj).toContainEqual({ row: 5, col: 4 });
    expect(adj).toContainEqual({ row: 4, col: 3 });
    expect(adj).toContainEqual({ row: 4, col: 5 });
  });

  it("returns 2 neighbors for a corner cell (0,0)", () => {
    const adj = getAdjacentCells(0, 0);
    expect(adj).toHaveLength(2);
    expect(adj).toContainEqual({ row: 1, col: 0 });
    expect(adj).toContainEqual({ row: 0, col: 1 });
  });

  it("returns 2 neighbors for a corner cell (7,7)", () => {
    const adj = getAdjacentCells(7, 7);
    expect(adj).toHaveLength(2);
    expect(adj).toContainEqual({ row: 6, col: 7 });
    expect(adj).toContainEqual({ row: 7, col: 6 });
  });

  it("returns 2 neighbors for corner (0,7)", () => {
    const adj = getAdjacentCells(0, 7);
    expect(adj).toHaveLength(2);
    expect(adj).toContainEqual({ row: 1, col: 7 });
    expect(adj).toContainEqual({ row: 0, col: 6 });
  });

  it("returns 2 neighbors for corner (7,0)", () => {
    const adj = getAdjacentCells(7, 0);
    expect(adj).toHaveLength(2);
    expect(adj).toContainEqual({ row: 6, col: 0 });
    expect(adj).toContainEqual({ row: 7, col: 1 });
  });

  it("returns 3 neighbors for an edge cell (0,3)", () => {
    const adj = getAdjacentCells(0, 3);
    expect(adj).toHaveLength(3);
    expect(adj).toContainEqual({ row: 1, col: 3 });
    expect(adj).toContainEqual({ row: 0, col: 2 });
    expect(adj).toContainEqual({ row: 0, col: 4 });
  });

  it("returns 3 neighbors for an edge cell (3,0)", () => {
    const adj = getAdjacentCells(3, 0);
    expect(adj).toHaveLength(3);
    expect(adj).toContainEqual({ row: 2, col: 0 });
    expect(adj).toContainEqual({ row: 4, col: 0 });
    expect(adj).toContainEqual({ row: 3, col: 1 });
  });

  it("returns 3 neighbors for bottom edge (7,4)", () => {
    const adj = getAdjacentCells(7, 4);
    expect(adj).toHaveLength(3);
    expect(adj).toContainEqual({ row: 6, col: 4 });
    expect(adj).toContainEqual({ row: 7, col: 3 });
    expect(adj).toContainEqual({ row: 7, col: 5 });
  });

  it("returns 3 neighbors for right edge (4,7)", () => {
    const adj = getAdjacentCells(4, 7);
    expect(adj).toHaveLength(3);
    expect(adj).toContainEqual({ row: 3, col: 7 });
    expect(adj).toContainEqual({ row: 5, col: 7 });
    expect(adj).toContainEqual({ row: 4, col: 6 });
  });
});

// ---------------------------------------------------------------------------
// isValidMove
// ---------------------------------------------------------------------------

describe("isValidMove", () => {
  it("allows first move on any empty cell", () => {
    const grid = emptyGrid();
    expect(isValidMove(grid, 3, 5, 1)).toBe(true);
    expect(isValidMove(grid, 0, 0, 1)).toBe(true);
    expect(isValidMove(grid, 7, 7, 2)).toBe(true);
  });

  it("rejects move on an occupied cell", () => {
    const grid = emptyGrid();
    setCell(grid, 3, 3, 1);
    expect(isValidMove(grid, 3, 3, 1)).toBe(false);
    expect(isValidMove(grid, 3, 3, 2)).toBe(false);
  });

  it("rejects out-of-bounds moves", () => {
    const grid = emptyGrid();
    expect(isValidMove(grid, -1, 0, 1)).toBe(false);
    expect(isValidMove(grid, 0, -1, 1)).toBe(false);
    expect(isValidMove(grid, 8, 0, 1)).toBe(false);
    expect(isValidMove(grid, 0, 8, 1)).toBe(false);
    expect(isValidMove(grid, 100, 100, 1)).toBe(false);
  });

  it("requires adjacency after first move", () => {
    const grid = emptyGrid();
    setCell(grid, 3, 3, 1);
    // Adjacent cells — valid
    expect(isValidMove(grid, 3, 4, 1)).toBe(true);
    expect(isValidMove(grid, 3, 2, 1)).toBe(true);
    expect(isValidMove(grid, 2, 3, 1)).toBe(true);
    expect(isValidMove(grid, 4, 3, 1)).toBe(true);
    // Non-adjacent cells — invalid
    expect(isValidMove(grid, 0, 0, 1)).toBe(false);
    expect(isValidMove(grid, 5, 5, 1)).toBe(false);
    // Diagonal — not adjacent (orthogonal only)
    expect(isValidMove(grid, 4, 4, 1)).toBe(false);
    expect(isValidMove(grid, 2, 2, 1)).toBe(false);
  });

  it("player 2 adjacency is independent of player 1 cells", () => {
    const grid = emptyGrid();
    setCell(grid, 3, 3, 1);
    // P2 has no cells yet — any empty cell is valid for P2
    expect(isValidMove(grid, 0, 0, 2)).toBe(true);
    // P2 places a cell
    setCell(grid, 6, 6, 2);
    // Now P2 needs adjacency to their own cells
    expect(isValidMove(grid, 6, 5, 2)).toBe(true); // adjacent to P2
    expect(isValidMove(grid, 0, 0, 2)).toBe(false); // not adjacent to P2
    // Adjacent to P1 but not P2 — invalid for P2
    expect(isValidMove(grid, 3, 4, 2)).toBe(false);
  });

  it("allows moves adjacent to any owned cell in a chain", () => {
    const grid = emptyGrid();
    // P1 has a chain: (0,0) → (0,1) → (0,2)
    setCell(grid, 0, 0, 1);
    setCell(grid, 0, 1, 1);
    setCell(grid, 0, 2, 1);
    // Can extend from either end or side
    expect(isValidMove(grid, 0, 3, 1)).toBe(true); // extend right
    expect(isValidMove(grid, 1, 0, 1)).toBe(true); // below start
    expect(isValidMove(grid, 1, 2, 1)).toBe(true); // below end
  });
});

// ---------------------------------------------------------------------------
// simulateCapture
// ---------------------------------------------------------------------------

describe("simulateCapture", () => {
  it("places a cell with no captures on an empty board", () => {
    const grid = emptyGrid();
    const result = simulateCapture(grid, 3, 3, 1);
    expect(result[3 * GRID_SIZE + 3]).toBe(1);
    // All other cells still empty
    const territory = calculateTerritory(result);
    expect(territory).toEqual({ p1: 1, p2: 0 });
  });

  it("does not mutate the original grid", () => {
    const grid = emptyGrid();
    const result = simulateCapture(grid, 0, 0, 1);
    expect(grid[0]).toBe(0);
    expect(result[0]).toBe(1);
  });

  it("captures an opponent cell surrounded on all 4 sides", () => {
    // Set up: P2 cell at (3,3), P1 cells at (2,3), (4,3), (3,2)
    // Placing P1 at (3,4) should surround and capture (3,3)
    const grid = emptyGrid();
    setCell(grid, 3, 3, 2); // opponent
    setCell(grid, 2, 3, 1); // above
    setCell(grid, 4, 3, 1); // below
    setCell(grid, 3, 2, 1); // left
    // Place P1 at (3,4) — right side, completing the surround
    const result = simulateCapture(grid, 3, 4, 1);
    expect(result[3 * GRID_SIZE + 3]).toBe(1); // captured!
    expect(result[3 * GRID_SIZE + 4]).toBe(1); // placed cell
    const territory = calculateTerritory(result);
    expect(territory).toEqual({ p1: 5, p2: 0 });
  });

  it("does not capture when opponent is not fully surrounded", () => {
    // P2 at (3,3), P1 at (2,3), (4,3), (3,2) — but NOT (3,4)
    // Placing P1 at (5,5) (not adjacent to opponent) — no capture
    const grid = emptyGrid();
    setCell(grid, 3, 3, 2);
    setCell(grid, 2, 3, 1);
    setCell(grid, 4, 3, 1);
    setCell(grid, 3, 2, 1);
    const result = simulateCapture(grid, 5, 5, 1);
    expect(result[3 * GRID_SIZE + 3]).toBe(2); // still opponent
  });

  it("captures multiple opponent cells in one move", () => {
    // P2 at (3,3) and (3,4). Surround both.
    // P1 at (2,3), (2,4), (4,3), (4,4), (3,2)
    // Placing P1 at (3,5) completes surround for (3,4)
    // (3,3) is surrounded by: up=(2,3)=P1, down=(4,3)=P1, left=(3,2)=P1, right=(3,4)=P2
    // So (3,3) NOT captured because right side is still P2
    // BUT (3,4) is surrounded by: up=(2,4)=P1, down=(4,4)=P1, left=(3,3)=P2, right=(3,5)=P1
    // So (3,4) NOT captured because left side is P2
    // Let me set up a proper double-capture scenario:
    //
    // P2 at (3,3) and (4,3) — both are neighbors of (3,4)? No.
    // Actually simulateCapture only checks neighbors of the *placed* cell.
    // So if I place at (3,4), it checks (2,4), (4,4), (3,3), (3,5).
    // Only (3,3) is P2 among those. So only (3,3) can be captured.
    //
    // For multiple captures, place a cell where multiple adjacent cells are P2
    // and each of those P2 cells is fully surrounded.
    const grid = emptyGrid();
    // P2 cells at (3,4) and (4,3) — both adjacent to placement at (3,3)? No.
    // Let me think: place P1 at (3,3). Neighbors are (2,3), (4,3), (3,2), (3,4).
    // Put P2 at (2,3) and (4,3). Surround (2,3) with P1: (1,3), (2,2), (2,4).
    // Surround (4,3) with P1: (5,3), (4,2), (4,4).
    setCell(grid, 2, 3, 2); // target 1
    setCell(grid, 4, 3, 2); // target 2
    // Surround (2,3): up=(1,3), left=(2,2), right=(2,4), down=(3,3)=P1 (placed)
    setCell(grid, 1, 3, 1);
    setCell(grid, 2, 2, 1);
    setCell(grid, 2, 4, 1);
    // Surround (4,3): down=(5,3), left=(4,2), right=(4,4), up=(3,3)=P1 (placed)
    setCell(grid, 5, 3, 1);
    setCell(grid, 4, 2, 1);
    setCell(grid, 4, 4, 1);

    const result = simulateCapture(grid, 3, 3, 1);
    expect(result[2 * GRID_SIZE + 3]).toBe(1); // captured
    expect(result[4 * GRID_SIZE + 3]).toBe(1); // captured
    expect(result[3 * GRID_SIZE + 3]).toBe(1); // placed
    const territory = calculateTerritory(result);
    // P1: 1,3 + 2,2 + 2,3(captured) + 2,4 + 3,3(placed) + 4,2 + 4,3(captured) + 4,4 + 5,3 = 9
    expect(territory.p1).toBe(9);
    expect(territory.p2).toBe(0);
  });

  it("captures an opponent cell on the edge (only 3 neighbors needed)", () => {
    // P2 at (0,3) — only has 3 neighbors: (1,3), (0,2), (0,4)
    const grid = emptyGrid();
    setCell(grid, 0, 3, 2);
    setCell(grid, 1, 3, 1);
    setCell(grid, 0, 2, 1);
    // Place P1 at (0,4) to complete the surround
    const result = simulateCapture(grid, 0, 4, 1);
    expect(result[0 * GRID_SIZE + 3]).toBe(1); // captured
  });

  it("captures an opponent cell in the corner (only 2 neighbors needed)", () => {
    // P2 at (0,0) — only has 2 neighbors: (1,0) and (0,1)
    const grid = emptyGrid();
    setCell(grid, 0, 0, 2);
    setCell(grid, 1, 0, 1);
    // Place P1 at (0,1) to complete surround
    const result = simulateCapture(grid, 0, 1, 1);
    expect(result[0]).toBe(1); // captured
  });

  it("player 2 can capture player 1 cells", () => {
    const grid = emptyGrid();
    setCell(grid, 3, 3, 1); // P1 target
    setCell(grid, 2, 3, 2); // above
    setCell(grid, 4, 3, 2); // below
    setCell(grid, 3, 2, 2); // left
    // Place P2 at (3,4) — completes surround
    const result = simulateCapture(grid, 3, 4, 2);
    expect(result[3 * GRID_SIZE + 3]).toBe(2); // captured by P2
  });

  it("does not capture own cells", () => {
    // P1 at (3,3) surrounded by P1 cells — should NOT be "captured"
    const grid = emptyGrid();
    setCell(grid, 3, 3, 1);
    setCell(grid, 2, 3, 1);
    setCell(grid, 4, 3, 1);
    setCell(grid, 3, 2, 1);
    const result = simulateCapture(grid, 3, 4, 1);
    expect(result[3 * GRID_SIZE + 3]).toBe(1); // still P1 (not "re-captured")
    const territory = calculateTerritory(result);
    expect(territory.p1).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// isGameOver
// ---------------------------------------------------------------------------

describe("isGameOver", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns false when time has not expired", () => {
    const now = Math.floor(Date.now() / 1000);
    // Game started now, 300s limit — should not be over
    expect(isGameOver(now, 300)).toBe(false);
  });

  it("returns true when time has expired", () => {
    const now = Math.floor(Date.now() / 1000);
    // Game started 301 seconds ago, 300s limit — should be over
    expect(isGameOver(now - 301, 300)).toBe(true);
  });

  it("returns true exactly at expiry time", () => {
    const now = Math.floor(Date.now() / 1000);
    // startTime + timeLimit = now → now >= now → true
    expect(isGameOver(now - 300, 300)).toBe(true);
  });

  it("returns false 1 second before expiry", () => {
    const now = Math.floor(Date.now() / 1000);
    // startTime + timeLimit = now + 1 → now >= now+1 → false
    expect(isGameOver(now - 299, 300)).toBe(false);
  });

  it("works with very short time limits", () => {
    const now = Math.floor(Date.now() / 1000);
    expect(isGameOver(now - 1, 1)).toBe(true);
    expect(isGameOver(now, 1)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// formatGameId
// ---------------------------------------------------------------------------

describe("formatGameId", () => {
  it("truncates to first 8 characters", () => {
    expect(formatGameId("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop")).toBe(
      "ABCDEFGH"
    );
  });

  it("handles a short string (less than 8 chars)", () => {
    expect(formatGameId("ABCD")).toBe("ABCD");
  });

  it("handles exactly 8 characters", () => {
    expect(formatGameId("12345678")).toBe("12345678");
  });

  it("handles a realistic base58 pubkey", () => {
    const pubkey = "48BoYvaU8Qy78HpUaJmnJMmEwAPtDroh1MciWLdpY2ig";
    expect(formatGameId(pubkey)).toBe("48BoYvaU");
  });
});

// ---------------------------------------------------------------------------
// buildEmojiGrid
// ---------------------------------------------------------------------------

describe("buildEmojiGrid", () => {
  it("renders an empty grid as all black squares", () => {
    const result = buildEmojiGrid(emptyGrid());
    const lines = result.split("\n");
    expect(lines).toHaveLength(GRID_SIZE);
    // Each row should be 8 black square emojis
    for (const line of lines) {
      expect(line).toBe("\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B");
    }
  });

  it("renders player 1 cells as green squares", () => {
    const grid = emptyGrid();
    setCell(grid, 0, 0, 1);
    const result = buildEmojiGrid(grid);
    const firstRow = result.split("\n")[0];
    expect(firstRow.startsWith("\uD83D\uDFE9")).toBe(true);
  });

  it("renders player 2 cells as purple squares", () => {
    const grid = emptyGrid();
    setCell(grid, 0, 0, 2);
    const result = buildEmojiGrid(grid);
    const firstRow = result.split("\n")[0];
    expect(firstRow.startsWith("\uD83D\uDFEA")).toBe(true);
  });

  it("renders mixed cells correctly", () => {
    const grid = emptyGrid();
    setCell(grid, 0, 0, 1);
    setCell(grid, 0, 1, 2);
    setCell(grid, 0, 2, 0);
    const result = buildEmojiGrid(grid);
    const firstRow = result.split("\n")[0];
    // Green, Purple, Black, then 5 more black
    expect(firstRow).toBe(
      "\uD83D\uDFE9\uD83D\uDFEA\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B\u2B1B"
    );
  });

  it("produces exactly GRID_SIZE rows", () => {
    const grid = emptyGrid();
    for (let i = 0; i < GRID_CELLS; i++) grid[i] = (i % 3) as CellOwner;
    const result = buildEmojiGrid(grid);
    expect(result.split("\n")).toHaveLength(GRID_SIZE);
  });
});

// ---------------------------------------------------------------------------
// buildShareText
// ---------------------------------------------------------------------------

describe("buildShareText", () => {
  it("formats a complete game result", () => {
    const grid = emptyGrid();
    // P1 owns 38 cells, P2 owns 26 cells
    for (let i = 0; i < 38; i++) grid[i] = 1;
    for (let i = 38; i < 64; i++) grid[i] = 2;

    const result: GameResult = {
      gameId: "48BoYvaU8Qy78HpUaJmnJMmEwAPtDroh1MciWLdpY2ig",
      winner: 1,
      winnerAddress: "WinnerPubkey111111111111111111111111111111111",
      loserAddress: "LoserPubkey1111111111111111111111111111111111",
      finalGrid: grid,
      finalScores: { player1: 38, player2: 26 },
      totalPot: 2_000_000_000, // 2 SOL
      duration: 245,
      totalTurns: 52,
    };

    const text = buildShareText(result);

    expect(text).toContain("RESPAWN #48BoYvaU");
    expect(text).toContain("Player 1 wins 38-26");
    expect(text).toContain("2.00 SOL pot");
    expect(text).toContain("52 turns in 245s");
    expect(text).toContain("Play at respawn.gg");
    // Should contain emoji grid
    expect(text).toContain("\uD83D\uDFE9");
    expect(text).toContain("\uD83D\uDFEA");
  });

  it("formats player 2 as winner correctly", () => {
    const grid = emptyGrid();
    for (let i = 0; i < 20; i++) grid[i] = 1;
    for (let i = 20; i < 64; i++) grid[i] = 2;

    const result: GameResult = {
      gameId: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop",
      winner: 2,
      winnerAddress: "Winner2222222222222222222222222222222222222222",
      loserAddress: "Loser22222222222222222222222222222222222222222",
      finalGrid: grid,
      finalScores: { player1: 20, player2: 44 },
      totalPot: 500_000_000, // 0.5 SOL
      duration: 60,
      totalTurns: 30,
    };

    const text = buildShareText(result);
    expect(text).toContain("Player 2 wins 20-44");
    expect(text).toContain("0.50 SOL pot");
  });

  it("formats small pot amounts correctly", () => {
    const grid = emptyGrid();
    grid[0] = 1;

    const result: GameResult = {
      gameId: "SMALLPOT123456789012345678901234567890123456",
      winner: 1,
      winnerAddress: "W",
      loserAddress: "L",
      finalGrid: grid,
      finalScores: { player1: 1, player2: 0 },
      totalPot: 10_000_000, // 0.01 SOL
      duration: 10,
      totalTurns: 1,
    };

    const text = buildShareText(result);
    expect(text).toContain("0.01 SOL pot");
  });
});
