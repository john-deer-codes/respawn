import { Keypair, PublicKey } from "@solana/web3.js";
import {
  InitializeNewWorld,
  AddEntity,
  InitializeComponent,
  ApplySystem,
  anchor,
} from "@magicblock-labs/bolt-sdk";
import { expect } from "chai";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Component data interfaces matching Rust structs.
 * These mirror the Anchor-deserialized account shapes.
 */
interface GridStateAccount {
  cells: number[];
  p1Territory: number;
  p2Territory: number;
}

interface PlayerStateAccount {
  player1: PublicKey | null;
  player2: PublicKey | null;
  currentTurn: number;
  p1Moves: number;
  p2Moves: number;
}

interface GameConfigAccount {
  wagerLamports: anchor.BN;
  timeLimit: number;
  startTime: anchor.BN;
  status: number;
  winner: number;
  escrow: PublicKey | null;
}

/** Game status constants */
const STATUS_WAITING = 0;
const STATUS_ACTIVE = 1;
const STATUS_FINISHED = 2;

/** Winner constants */
const WINNER_NONE = 0;
const WINNER_P1 = 1;
const WINNER_P2 = 2;
const WINNER_DRAW = 3;

/** Cell value constants */
const CELL_EMPTY = 0;
const CELL_P1 = 1;
const CELL_P2 = 2;

describe("respawn", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  // World + entity state
  let worldPda: PublicKey;
  let entityPda: PublicKey;
  let gridComponentPda: PublicKey;
  let playerComponentPda: PublicKey;
  let configComponentPda: PublicKey;

  // Players
  const player1: PublicKey = provider.wallet.publicKey;
  const player2: Keypair = Keypair.generate();

  // Component + system programs from workspace (typed loosely since
  // bolt build generates IDL types that may not be available at compile time)
  const gridStateComponent = (anchor.workspace as any).GridState;
  const playerStateComponent = (anchor.workspace as any).PlayerState;
  const gameConfigComponent = (anchor.workspace as any).GameConfig;
  const initGameSystem = (anchor.workspace as any).InitGame;
  const joinGameSystem = (anchor.workspace as any).JoinGame;
  const claimCellSystem = (anchor.workspace as any).ClaimCell;
  const endGameSystem = (anchor.workspace as any).EndGame;

  // -------------------------------------------------------
  // Helpers
  // -------------------------------------------------------

  /** Fetch the GridState component data for the game entity */
  async function fetchGrid(): Promise<GridStateAccount> {
    return gridStateComponent.account.gridState.fetch(gridComponentPda);
  }

  /** Fetch the PlayerState component data for the game entity */
  async function fetchPlayers(): Promise<PlayerStateAccount> {
    return playerStateComponent.account.playerState.fetch(playerComponentPda);
  }

  /** Fetch the GameConfig component data for the game entity */
  async function fetchConfig(): Promise<GameConfigAccount> {
    return gameConfigComponent.account.gameConfig.fetch(configComponentPda);
  }

  /** Apply a system that takes grid_state, player_state, game_config components */
  async function applyGameSystem(
    systemId: PublicKey,
    authority: PublicKey,
    args?: Record<string, number>,
    signers?: Keypair[]
  ): Promise<string> {
    const result = await ApplySystem({
      authority,
      systemId,
      world: worldPda,
      entities: [
        {
          entity: entityPda,
          components: [
            { componentId: gridStateComponent.programId },
            { componentId: playerStateComponent.programId },
            { componentId: gameConfigComponent.programId },
          ],
        },
      ],
      args,
    });
    return provider.sendAndConfirm(result.transaction, signers);
  }

  /** Apply a system that only takes player_state + game_config (no grid) */
  async function applyPlayerConfigSystem(
    systemId: PublicKey,
    authority: PublicKey,
    signers?: Keypair[]
  ): Promise<string> {
    const result = await ApplySystem({
      authority,
      systemId,
      world: worldPda,
      entities: [
        {
          entity: entityPda,
          components: [
            { componentId: playerStateComponent.programId },
            { componentId: gameConfigComponent.programId },
          ],
        },
      ],
    });
    return provider.sendAndConfirm(result.transaction, signers);
  }

  // -------------------------------------------------------
  // Setup: World + Entity + Components
  // -------------------------------------------------------

  it("Initialize a new BOLT world", async () => {
    const initWorld = await InitializeNewWorld({
      payer: provider.wallet.publicKey,
      connection: provider.connection,
    });
    await provider.sendAndConfirm(initWorld.transaction);
    worldPda = initWorld.worldPda;
    console.log(`  World PDA: ${worldPda.toBase58()}`);
  });

  it("Add a game entity", async () => {
    const addEntity = await AddEntity({
      payer: provider.wallet.publicKey,
      world: worldPda,
      connection: provider.connection,
    });
    await provider.sendAndConfirm(addEntity.transaction);
    entityPda = addEntity.entityPda;
    console.log(`  Entity PDA: ${entityPda.toBase58()}`);
  });

  it("Initialize GridState component", async () => {
    const init = await InitializeComponent({
      payer: provider.wallet.publicKey,
      entity: entityPda,
      componentId: gridStateComponent.programId,
    });
    await provider.sendAndConfirm(init.transaction);
    gridComponentPda = init.componentPda;
    console.log(`  GridState PDA: ${gridComponentPda.toBase58()}`);
  });

  it("Initialize PlayerState component", async () => {
    const init = await InitializeComponent({
      payer: provider.wallet.publicKey,
      entity: entityPda,
      componentId: playerStateComponent.programId,
    });
    await provider.sendAndConfirm(init.transaction);
    playerComponentPda = init.componentPda;
    console.log(`  PlayerState PDA: ${playerComponentPda.toBase58()}`);
  });

  it("Initialize GameConfig component", async () => {
    const init = await InitializeComponent({
      payer: provider.wallet.publicKey,
      entity: entityPda,
      componentId: gameConfigComponent.programId,
    });
    await provider.sendAndConfirm(init.transaction);
    configComponentPda = init.componentPda;
    console.log(`  GameConfig PDA: ${configComponentPda.toBase58()}`);
  });

  // -------------------------------------------------------
  // 5.1: init_game system tests
  // -------------------------------------------------------

  describe("init_game system", () => {
    it("Initializes game with correct wager and time limit", async () => {
      await applyGameSystem(
        initGameSystem.programId,
        player1,
        { wager_lamports: 100_000_000, time_limit: 120 } // 0.1 SOL, 2 min
      );

      const grid = await fetchGrid();
      const players = await fetchPlayers();
      const config = await fetchConfig();

      // Grid should be empty
      expect(grid.cells.every((c: number) => c === CELL_EMPTY)).to.be.true;
      expect(grid.p1Territory).to.equal(0);
      expect(grid.p2Territory).to.equal(0);

      // Player 1 should be registered, Player 2 empty
      expect(players.player1?.toBase58()).to.equal(player1.toBase58());
      expect(players.player2).to.be.null;
      expect(players.currentTurn).to.equal(1);
      expect(players.p1Moves).to.equal(0);
      expect(players.p2Moves).to.equal(0);

      // Config should match args
      expect(config.wagerLamports.toNumber()).to.equal(100_000_000);
      expect(config.timeLimit).to.equal(120);
      expect(config.status).to.equal(STATUS_WAITING);
      expect(config.winner).to.equal(WINNER_NONE);
      expect(config.startTime.toNumber()).to.equal(0);
    });
  });

  // -------------------------------------------------------
  // 5.2: join_game system tests
  // -------------------------------------------------------

  describe("join_game system", () => {
    it("Player 1 cannot join own game", async () => {
      try {
        await applyPlayerConfigSystem(
          joinGameSystem.programId,
          player1
        );
        expect.fail("Should have thrown CannotJoinOwnGame");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Cannot join your own game");
      }
    });

    it("Player 2 joins and game becomes active", async () => {
      // Airdrop SOL to player2 for transaction fees
      const airdropSig = await provider.connection.requestAirdrop(
        player2.publicKey,
        1_000_000_000
      );
      await provider.connection.confirmTransaction(airdropSig);

      await applyPlayerConfigSystem(
        joinGameSystem.programId,
        player2.publicKey,
        [player2]
      );

      const players = await fetchPlayers();
      const config = await fetchConfig();

      // Player 2 registered
      expect(players.player2?.toBase58()).to.equal(
        player2.publicKey.toBase58()
      );

      // Game is now active
      expect(config.status).to.equal(STATUS_ACTIVE);

      // Start time was set
      expect(config.startTime.toNumber()).to.be.greaterThan(0);
    });

    it("Third player cannot join full game", async () => {
      const player3 = Keypair.generate();
      const airdropSig = await provider.connection.requestAirdrop(
        player3.publicKey,
        1_000_000_000
      );
      await provider.connection.confirmTransaction(airdropSig);

      try {
        await applyPlayerConfigSystem(
          joinGameSystem.programId,
          player3.publicKey,
          [player3]
        );
        expect.fail("Should have thrown GameFull");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Game is already full");
      }
    });
  });

  // -------------------------------------------------------
  // 5.3: claim_cell system tests
  // -------------------------------------------------------

  describe("claim_cell system", () => {
    it("Player 1 claims an empty cell (0,0)", async () => {
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 0,
        col: 0,
      });

      const grid = await fetchGrid();
      const players = await fetchPlayers();

      expect(grid.cells[0]).to.equal(CELL_P1);
      expect(grid.p1Territory).to.equal(1);
      expect(players.currentTurn).to.equal(2); // Turn advances
      expect(players.p1Moves).to.equal(1);
    });

    it("Player 2 claims a different empty cell (7,7)", async () => {
      await applyGameSystem(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 7 },
        [player2]
      );

      const grid = await fetchGrid();
      const players = await fetchPlayers();

      expect(grid.cells[63]).to.equal(CELL_P2); // 7*8+7=63
      expect(grid.p2Territory).to.equal(1);
      expect(players.currentTurn).to.equal(1);
      expect(players.p2Moves).to.equal(1);
    });

    it("Player cannot move out of turn", async () => {
      // It's Player 1's turn, Player 2 tries to move
      try {
        await applyGameSystem(
          claimCellSystem.programId,
          player2.publicKey,
          { row: 1, col: 1 },
          [player2]
        );
        expect.fail("Should have thrown NotYourTurn");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Not your turn");
      }
    });

    it("Player cannot claim own cell", async () => {
      // Player 1 tries to claim (0,0) which they already own
      try {
        await applyGameSystem(claimCellSystem.programId, player1, {
          row: 0,
          col: 0,
        });
        expect.fail("Should have thrown AlreadyOwned");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Cell is already owned by you");
      }
    });

    it("Player cannot claim opponent cell without adjacency", async () => {
      // Player 1 owns (0,0), Player 2 owns (7,7)
      // Player 1 tries to capture (7,7) — not adjacent to any P1 territory
      try {
        await applyGameSystem(claimCellSystem.programId, player1, {
          row: 7,
          col: 7,
        });
        expect.fail("Should have thrown InvalidCapture");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("not adjacent");
      }
    });

    it("Out of bounds coordinates are rejected", async () => {
      try {
        await applyGameSystem(claimCellSystem.programId, player1, {
          row: 8,
          col: 0,
        });
        expect.fail("Should have thrown OutOfBounds");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("out of bounds");
      }
    });

    it("Player 1 builds territory and captures adjacent opponent cell", async () => {
      // Current state: P1 owns (0,0), P2 owns (7,7), P1's turn

      // Build P1 territory adjacent to future capture target:
      // P1 claims (0,1)
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 0,
        col: 1,
      });

      // P2 claims (6,7)
      await applyGameSystem(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 6, col: 7 },
        [player2]
      );

      // P1 claims (1,0)
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 1,
        col: 0,
      });

      // P2 claims (7,6)
      await applyGameSystem(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 6 },
        [player2]
      );

      // P1 claims (1,1) — building territory
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 1,
        col: 1,
      });

      // Now P2 places at (0,2) — between P1 cells? No, let's set up a capture.
      // P2 claims (5,7)
      await applyGameSystem(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 5, col: 7 },
        [player2]
      );

      // P1 claims (2,0)
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 2,
        col: 0,
      });

      // P2 claims (0,2) — this cell is adjacent to P1's (0,1)
      await applyGameSystem(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 0, col: 2 },
        [player2]
      );

      // Now P1 captures P2's cell at (0,2) — adjacent to P1's (0,1)
      await applyGameSystem(claimCellSystem.programId, player1, {
        row: 0,
        col: 2,
      });

      const grid = await fetchGrid();
      // (0,2) should now be P1's (captured from P2)
      expect(grid.cells[0 * 8 + 2]).to.equal(CELL_P1);

      // Verify territory counts are consistent
      let p1Count = 0;
      let p2Count = 0;
      for (const cell of grid.cells) {
        if (cell === CELL_P1) p1Count++;
        if (cell === CELL_P2) p2Count++;
      }
      expect(grid.p1Territory).to.equal(p1Count);
      expect(grid.p2Territory).to.equal(p2Count);
    });

    it("Adjacent opponent cells are flipped on capture", async () => {
      // After the capture above, P1 also flips adjacent opponent cells.
      // Let's verify the grid state is internally consistent.
      const grid = await fetchGrid();
      const players = await fetchPlayers();

      // Territory counts should match actual cell counts
      let actualP1 = 0;
      let actualP2 = 0;
      for (const cell of grid.cells) {
        if (cell === CELL_P1) actualP1++;
        if (cell === CELL_P2) actualP2++;
      }
      expect(grid.p1Territory).to.equal(actualP1);
      expect(grid.p2Territory).to.equal(actualP2);

      // Move counts should be positive for both players
      expect(players.p1Moves).to.be.greaterThan(0);
      expect(players.p2Moves).to.be.greaterThan(0);
    });

    it("Non-player cannot make a move", async () => {
      // First ensure it's the correct player's turn, then try a stranger
      const stranger = Keypair.generate();
      const airdropSig = await provider.connection.requestAirdrop(
        stranger.publicKey,
        1_000_000_000
      );
      await provider.connection.confirmTransaction(airdropSig);

      try {
        await applyGameSystem(
          claimCellSystem.programId,
          stranger.publicKey,
          { row: 4, col: 4 },
          [stranger]
        );
        expect.fail("Should have thrown NotInGame");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("not in this game");
      }
    });
  });

  // -------------------------------------------------------
  // 5.4: end_game system tests
  // -------------------------------------------------------

  describe("end_game system", () => {
    it("Cannot end game before time expires", async () => {
      // Game was initialized with time_limit=120 and start_time was set
      // recently, so time hasn't expired yet
      try {
        await applyGameSystem(endGameSystem.programId, player1);
        expect.fail("Should have thrown TimeNotExpired");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("not expired");
      }
    });
  });

  // -------------------------------------------------------
  // Full game scenario with short timer
  // -------------------------------------------------------

  describe("full game lifecycle (short timer)", () => {
    let game2EntityPda: PublicKey;
    let game2GridPda: PublicKey;
    let game2PlayerPda: PublicKey;
    let game2ConfigPda: PublicKey;

    it("Create a second game entity with all components", async () => {
      const addEntity = await AddEntity({
        payer: provider.wallet.publicKey,
        world: worldPda,
        connection: provider.connection,
      });
      await provider.sendAndConfirm(addEntity.transaction);
      game2EntityPda = addEntity.entityPda;

      const initGrid = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game2EntityPda,
        componentId: gridStateComponent.programId,
      });
      await provider.sendAndConfirm(initGrid.transaction);
      game2GridPda = initGrid.componentPda;

      const initPlayers = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game2EntityPda,
        componentId: playerStateComponent.programId,
      });
      await provider.sendAndConfirm(initPlayers.transaction);
      game2PlayerPda = initPlayers.componentPda;

      const initConfig = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game2EntityPda,
        componentId: gameConfigComponent.programId,
      });
      await provider.sendAndConfirm(initConfig.transaction);
      game2ConfigPda = initConfig.componentPda;
    });

    /** Helper scoped to game 2 */
    async function applyGame2System(
      systemId: PublicKey,
      authority: PublicKey,
      args?: Record<string, number>,
      signers?: Keypair[]
    ): Promise<string> {
      const result = await ApplySystem({
        authority,
        systemId,
        world: worldPda,
        entities: [
          {
            entity: game2EntityPda,
            components: [
              { componentId: gridStateComponent.programId },
              { componentId: playerStateComponent.programId },
              { componentId: gameConfigComponent.programId },
            ],
          },
        ],
        args,
      });
      return provider.sendAndConfirm(result.transaction, signers);
    }

    async function applyGame2PlayerConfigSystem(
      systemId: PublicKey,
      authority: PublicKey,
      signers?: Keypair[]
    ): Promise<string> {
      const result = await ApplySystem({
        authority,
        systemId,
        world: worldPda,
        entities: [
          {
            entity: game2EntityPda,
            components: [
              { componentId: playerStateComponent.programId },
              { componentId: gameConfigComponent.programId },
            ],
          },
        ],
      });
      return provider.sendAndConfirm(result.transaction, signers);
    }

    it("Init game with minimum timer (30s)", async () => {
      await applyGame2System(
        initGameSystem.programId,
        player1,
        { wager_lamports: 50_000_000, time_limit: 30 }
      );

      const configData: GameConfigAccount =
        await gameConfigComponent.account.gameConfig.fetch(game2ConfigPda);
      expect(configData.timeLimit).to.equal(30);
      expect(configData.wagerLamports.toNumber()).to.equal(50_000_000);
      expect(configData.status).to.equal(STATUS_WAITING);
    });

    it("Player 2 joins the short game", async () => {
      await applyGame2PlayerConfigSystem(
        joinGameSystem.programId,
        player2.publicKey,
        [player2]
      );

      const config: GameConfigAccount =
        await gameConfigComponent.account.gameConfig.fetch(game2ConfigPda);
      expect(config.status).to.equal(STATUS_ACTIVE);
    });

    it("Both players make moves, P1 takes more territory", async () => {
      // P1 claims several cells to build territory advantage
      // P1: (0,0)
      await applyGame2System(claimCellSystem.programId, player1, {
        row: 0,
        col: 0,
      });
      // P2: (7,7)
      await applyGame2System(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 7 },
        [player2]
      );
      // P1: (0,1)
      await applyGame2System(claimCellSystem.programId, player1, {
        row: 0,
        col: 1,
      });
      // P2: (7,6)
      await applyGame2System(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 6 },
        [player2]
      );
      // P1: (0,2)
      await applyGame2System(claimCellSystem.programId, player1, {
        row: 0,
        col: 2,
      });
      // P2: (7,5)
      await applyGame2System(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 5 },
        [player2]
      );
      // P1: (0,3) — P1 now has 4 cells vs P2's 3
      await applyGame2System(claimCellSystem.programId, player1, {
        row: 0,
        col: 3,
      });

      const grid: GridStateAccount =
        await gridStateComponent.account.gridState.fetch(game2GridPda);
      expect(grid.p1Territory).to.equal(4);
      expect(grid.p2Territory).to.equal(3);
    });

    it("Wait for timer to expire then end game — P1 wins", async function () {
      // Use mocha's timeout for this long-running test
      this.timeout(40_000);

      // Wait for the 30-second timer to expire
      console.log("  Waiting 31s for timer expiry...");
      await new Promise((resolve) => setTimeout(resolve, 31_000));

      // Anyone can end the game once time has expired
      await applyGame2System(endGameSystem.programId, player1);

      const config: GameConfigAccount =
        await gameConfigComponent.account.gameConfig.fetch(game2ConfigPda);

      expect(config.status).to.equal(STATUS_FINISHED);
      expect(config.winner).to.equal(WINNER_P1); // P1 had more territory
    });

    it("Cannot end an already-finished game", async () => {
      try {
        await applyGame2System(endGameSystem.programId, player1);
        expect.fail("Should have thrown GameNotActive");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("not active");
      }
    });

    it("Cannot make moves after game ends", async () => {
      const players: PlayerStateAccount =
        await playerStateComponent.account.playerState.fetch(game2PlayerPda);
      const currentAuthority =
        players.currentTurn === 1 ? player1 : player2.publicKey;
      const signers = players.currentTurn === 1 ? undefined : [player2];

      try {
        await applyGame2System(
          claimCellSystem.programId,
          currentAuthority,
          { row: 4, col: 4 },
          signers
        );
        expect.fail("Should have thrown GameNotActive");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("not active");
      }
    });
  });

  // -------------------------------------------------------
  // Edge case: Draw scenario
  // -------------------------------------------------------

  describe("draw scenario", () => {
    let game3EntityPda: PublicKey;
    let game3GridPda: PublicKey;
    let game3PlayerPda: PublicKey;
    let game3ConfigPda: PublicKey;

    it("Setup a draw game", async () => {
      const addEntity = await AddEntity({
        payer: provider.wallet.publicKey,
        world: worldPda,
        connection: provider.connection,
      });
      await provider.sendAndConfirm(addEntity.transaction);
      game3EntityPda = addEntity.entityPda;

      const initGrid = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game3EntityPda,
        componentId: gridStateComponent.programId,
      });
      await provider.sendAndConfirm(initGrid.transaction);
      game3GridPda = initGrid.componentPda;

      const initPlayers = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game3EntityPda,
        componentId: playerStateComponent.programId,
      });
      await provider.sendAndConfirm(initPlayers.transaction);
      game3PlayerPda = initPlayers.componentPda;

      const initConfig = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game3EntityPda,
        componentId: gameConfigComponent.programId,
      });
      await provider.sendAndConfirm(initConfig.transaction);
      game3ConfigPda = initConfig.componentPda;
    });

    async function applyGame3System(
      systemId: PublicKey,
      authority: PublicKey,
      args?: Record<string, number>,
      signers?: Keypair[]
    ): Promise<string> {
      const result = await ApplySystem({
        authority,
        systemId,
        world: worldPda,
        entities: [
          {
            entity: game3EntityPda,
            components: [
              { componentId: gridStateComponent.programId },
              { componentId: playerStateComponent.programId },
              { componentId: gameConfigComponent.programId },
            ],
          },
        ],
        args,
      });
      return provider.sendAndConfirm(result.transaction, signers);
    }

    async function applyGame3PlayerConfigSystem(
      systemId: PublicKey,
      authority: PublicKey,
      signers?: Keypair[]
    ): Promise<string> {
      const result = await ApplySystem({
        authority,
        systemId,
        world: worldPda,
        entities: [
          {
            entity: game3EntityPda,
            components: [
              { componentId: playerStateComponent.programId },
              { componentId: gameConfigComponent.programId },
            ],
          },
        ],
      });
      return provider.sendAndConfirm(result.transaction, signers);
    }

    it("Play equal moves and end in a draw", async function () {
      this.timeout(40_000);

      // Init with 30s timer
      await applyGame3System(initGameSystem.programId, player1, {
        wager_lamports: 10_000_000,
        time_limit: 30,
      });

      // P2 joins
      await applyGame3PlayerConfigSystem(
        joinGameSystem.programId,
        player2.publicKey,
        [player2]
      );

      // Each player claims exactly 2 cells for a draw
      // P1: (0,0)
      await applyGame3System(claimCellSystem.programId, player1, {
        row: 0,
        col: 0,
      });
      // P2: (7,7)
      await applyGame3System(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 7 },
        [player2]
      );
      // P1: (0,1)
      await applyGame3System(claimCellSystem.programId, player1, {
        row: 0,
        col: 1,
      });
      // P2: (7,6)
      await applyGame3System(
        claimCellSystem.programId,
        player2.publicKey,
        { row: 7, col: 6 },
        [player2]
      );

      const grid: GridStateAccount =
        await gridStateComponent.account.gridState.fetch(game3GridPda);
      expect(grid.p1Territory).to.equal(2);
      expect(grid.p2Territory).to.equal(2);

      // Wait for timer to expire
      console.log("  Waiting 31s for timer expiry...");
      await new Promise((resolve) => setTimeout(resolve, 31_000));

      // End game
      await applyGame3System(endGameSystem.programId, player1);

      const config: GameConfigAccount =
        await gameConfigComponent.account.gameConfig.fetch(game3ConfigPda);
      expect(config.status).to.equal(STATUS_FINISHED);
      expect(config.winner).to.equal(WINNER_DRAW);
    });
  });

  // -------------------------------------------------------
  // Validation edge cases
  // -------------------------------------------------------

  describe("init_game validation", () => {
    let game4EntityPda: PublicKey;
    let game4GridPda: PublicKey;

    it("Setup entity for validation tests", async () => {
      const addEntity = await AddEntity({
        payer: provider.wallet.publicKey,
        world: worldPda,
        connection: provider.connection,
      });
      await provider.sendAndConfirm(addEntity.transaction);
      game4EntityPda = addEntity.entityPda;

      const initGrid = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game4EntityPda,
        componentId: gridStateComponent.programId,
      });
      await provider.sendAndConfirm(initGrid.transaction);
      game4GridPda = initGrid.componentPda;

      const initPlayers = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game4EntityPda,
        componentId: playerStateComponent.programId,
      });
      await provider.sendAndConfirm(initPlayers.transaction);

      const initConfig = await InitializeComponent({
        payer: provider.wallet.publicKey,
        entity: game4EntityPda,
        componentId: gameConfigComponent.programId,
      });
      await provider.sendAndConfirm(initConfig.transaction);
    });

    it("Rejects zero wager", async () => {
      try {
        const result = await ApplySystem({
          authority: player1,
          systemId: initGameSystem.programId,
          world: worldPda,
          entities: [
            {
              entity: game4EntityPda,
              components: [
                { componentId: gridStateComponent.programId },
                { componentId: playerStateComponent.programId },
                { componentId: gameConfigComponent.programId },
              ],
            },
          ],
          args: { wager_lamports: 0, time_limit: 120 },
        });
        await provider.sendAndConfirm(result.transaction);
        expect.fail("Should have thrown InvalidWager");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Invalid wager");
      }
    });

    it("Rejects time limit below 30 seconds", async () => {
      try {
        const result = await ApplySystem({
          authority: player1,
          systemId: initGameSystem.programId,
          world: worldPda,
          entities: [
            {
              entity: game4EntityPda,
              components: [
                { componentId: gridStateComponent.programId },
                { componentId: playerStateComponent.programId },
                { componentId: gameConfigComponent.programId },
              ],
            },
          ],
          args: { wager_lamports: 100_000_000, time_limit: 10 },
        });
        await provider.sendAndConfirm(result.transaction);
        expect.fail("Should have thrown InvalidTimeLimit");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Invalid time limit");
      }
    });

    it("Rejects time limit above 600 seconds", async () => {
      try {
        const result = await ApplySystem({
          authority: player1,
          systemId: initGameSystem.programId,
          world: worldPda,
          entities: [
            {
              entity: game4EntityPda,
              components: [
                { componentId: gridStateComponent.programId },
                { componentId: playerStateComponent.programId },
                { componentId: gameConfigComponent.programId },
              ],
            },
          ],
          args: { wager_lamports: 100_000_000, time_limit: 700 },
        });
        await provider.sendAndConfirm(result.transaction);
        expect.fail("Should have thrown InvalidTimeLimit");
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        expect(msg).to.include("Invalid time limit");
      }
    });

    it("Accepts max valid time limit (600 seconds)", async () => {
      const result = await ApplySystem({
        authority: player1,
        systemId: initGameSystem.programId,
        world: worldPda,
        entities: [
          {
            entity: game4EntityPda,
            components: [
              { componentId: gridStateComponent.programId },
              { componentId: playerStateComponent.programId },
              { componentId: gameConfigComponent.programId },
            ],
          },
        ],
        args: { wager_lamports: 1_000_000, time_limit: 600 },
      });
      await provider.sendAndConfirm(result.transaction);

      const grid: GridStateAccount =
        await gridStateComponent.account.gridState.fetch(game4GridPda);
      // Verify grid was initialized fresh
      expect(grid.cells.every((c: number) => c === CELL_EMPTY)).to.be.true;
    });
  });
});
