# RESPAWN

**Social Prediction Gaming via Solana Blinks**

> Territory capture. Real stakes. On-chain.

RESPAWN is a real-time territory capture game where two players compete on an 8x8 grid with SOL wagers, spectators predict outcomes via a pari-mutuel prediction market, and the entire experience is shareable via Solana Blinks on Twitter and Discord.

Built for the [Solana Graveyard Hack](https://solana.com/graveyard-hack) (Feb 12-27, 2026) — resurrecting on-chain gaming and Blinks, two "dead" Solana categories.

---

## How It Works

```
1. CREATE    Player creates a game, sets a SOL wager
2. SHARE     Gets a Blink URL, shares on Twitter/Discord
3. CHALLENGE Opponent clicks Blink, matches wager, game starts
4. PLAY      Real-time territory capture on 8x8 grid (2 min timer)
5. PREDICT   Spectators stake SOL on who wins via prediction Blinks
6. SETTLE    Game ends, wager settles, predictions resolve automatically
7. SHARE     Wordle-style result card shared as a new Blink
```

## Game Mechanics

- **8x8 grid**, 2 players, turn-based
- Claim empty cells freely, or capture opponent cells adjacent to your territory
- Capturing a cell flips all adjacent opponent cells (territory flip mechanic)
- Most territory when the timer expires wins
- Winner takes the full wager pot

## Architecture

```
                 TWITTER / DISCORD / WEB
                        |
                   [Blink URLs]
                        |
                 +--------------+
                 |  Next.js App |
                 |  (Frontend)  |
                 +-+----+----+--+
                   |    |    |
         +---------+    |    +----------+
         |              |               |
  /api/actions/*   Game Board     Wallet Adapter
  (Blinks API)    (React/Canvas)
         |              |               |
         v              v               v
  +----------------+  +------------------+
  | Mainnet Solana |  | Ephemeral Rollup |
  | - Prediction   |  |  (MagicBlock)    |
  |   Program      |  | - BOLT World     |
  | - Wager Escrow |  | - Grid Component |
  +-------+--------+  | - Game Systems   |
          ^            +--------+---------+
          |                     |
          +---------------------+
           commit_and_undelegate
           + crank resolves predictions
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, Tailwind CSS, React |
| Wallet | @solana/wallet-adapter-react |
| Game Engine | MagicBlock BOLT ECS (bolt-sdk) |
| Real-time | MagicBlock Ephemeral Rollups |
| Blinks | @solana/actions |
| Contracts | Anchor (prediction/wager) + BOLT (game logic) |
| Crank | Node.js service for automated resolution |

---

## Project Structure

```
respawn/
├── anchor/                              # Mainnet Anchor program
│   └── programs/respawn-predictions/
│       └── src/
│           ├── lib.rs                   # Program entry (7 instructions)
│           ├── instructions/            # create_game_escrow, match_wager,
│           │                            # place_prediction, resolve_game,
│           │                            # claim_winnings, cancel_game
│           ├── state/                   # GameEscrow, PredictionPool, Prediction
│           └── errors.rs
├── bolt/                                # BOLT ECS game programs
│   └── programs-ecs/
│       ├── components/
│       │   ├── grid-state/              # 8x8 cell ownership + territory counts
│       │   ├── player-state/            # Player pubkeys, turns, move counts
│       │   └── game-config/             # Wager, timer, status, winner
│       └── systems/
│           ├── init-game/               # Initialize grid + register creator
│           ├── join-game/               # Register opponent + start timer
│           ├── claim-cell/              # Territory capture + flip logic
│           └── end-game/                # Determine winner by territory count
├── app/                                 # Next.js frontend
│   └── src/
│       ├── app/
│       │   ├── page.tsx                 # Landing / lobby
│       │   ├── create/                  # Create game form
│       │   ├── game/[gameId]/           # Live game view
│       │   ├── results/[gameId]/        # Post-game results
│       │   └── api/actions/             # Blinks API routes
│       │       ├── create/              # Create game Blink
│       │       ├── challenge/[gameId]/  # Accept challenge Blink
│       │       ├── predict/[gameId]/    # Predict winner Blink
│       │       └── result/[gameId]/     # Completed game Blink
│       ├── components/
│       │   ├── game/                    # GameBoard, GameCell, GameTimer, GameScore
│       │   ├── prediction/              # PredictionPanel
│       │   ├── lobby/                   # GameList, CreateGameForm
│       │   └── share/                   # ResultCard, ShareButton
│       ├── hooks/                       # useGameState, useGameActions,
│       │                                # usePredictionPool, useBoltWorld
│       ├── lib/
│       │   ├── constants.ts             # All program IDs (centralized)
│       │   ├── types.ts                 # TypeScript types
│       │   ├── game-logic.ts            # Client-side game utilities
│       │   └── blink-utils.ts           # Blink URL builders
│       └── providers/                   # Solana, MagicBlock, Game providers
├── crank/                               # Automated resolution service
│   └── src/
│       ├── index.ts                     # Entry point
│       ├── config.ts                    # RPC + program config
│       ├── game-watcher.ts              # Monitors game state changes
│       ├── prediction-resolver.ts       # Settles wagers + predictions
│       └── timer-enforcer.ts            # Auto-ends expired games
├── resources/                           # Reference repos
├── .env.example                         # Environment variable template
└── package.json                         # Workspace root
```

---

## Getting Started

### Prerequisites

- Node.js >= 18
- Rust + Cargo
- Solana CLI (`solana-cli`)
- Anchor CLI (`anchor-cli 0.30.1`)
- BOLT CLI (`@magicblock-labs/bolt-cli`)

### 1. Clone and Install

```bash
cd respawn
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your RPC endpoints and keypair paths
```

### 3. Build Programs

```bash
# Build BOLT ECS components + systems
cd bolt && bolt build

# Build Anchor prediction program
cd ../anchor && anchor build
```

After building, update the program IDs in your `.env` file or `app/src/lib/constants.ts`. The program IDs are printed after each build.

### 4. Deploy to Devnet

```bash
# Set Solana to devnet
solana config set --url devnet

# Airdrop SOL for deployment
solana airdrop 5

# Deploy BOLT programs
cd bolt && bolt deploy

# Deploy Anchor program
cd ../anchor && anchor deploy
```

### 5. Run the Frontend

```bash
cd app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 6. Run the Crank (optional)

```bash
cd crank
npm install
cp .env.example .env
npm start
```

---

## Smart Contract Details

### BOLT ECS Game Program (Ephemeral Rollup)

Three components define the game state:

| Component | Fields |
|-----------|--------|
| `GridState` | `cells: [u8; 64]`, `p1_territory: u8`, `p2_territory: u8` |
| `PlayerState` | `player1: Option<Pubkey>`, `player2: Option<Pubkey>`, `current_turn: u8`, move counts |
| `GameConfig` | `wager_lamports: u64`, `time_limit: u16`, `start_time: i64`, `status: u8`, `winner: u8` |

Four systems implement game logic:

| System | Description |
|--------|-------------|
| `InitGame` | Sets up grid, registers creator as P1, configures wager/timer |
| `JoinGame` | Registers opponent as P2, starts the game timer |
| `ClaimCell` | Validates move, claims cell, flips adjacent opponent cells, recalculates territory |
| `EndGame` | Checks timer expiry, determines winner by territory count |

### Anchor Prediction/Wager Program (Mainnet)

| Account | PDA Seed | Purpose |
|---------|----------|---------|
| `GameEscrow` | `["escrow", game_entity]` | Holds wager SOL for both players |
| `PredictionPool` | `["prediction_pool", game_entity]` | Tracks aggregate stakes per side |
| `Prediction` | `["prediction", pool, predictor]` | Individual prediction records |

Payout model: **Pari-mutuel** — winning predictors split the losing side's pool proportional to their stake.

---

## Blinks Integration

All game actions are accessible via Solana Blinks (blockchain links):

| Endpoint | Action |
|----------|--------|
| `GET/POST /api/actions/create` | Create a new game with SOL wager |
| `GET/POST /api/actions/challenge/[gameId]` | Accept a challenge + match wager |
| `GET/POST /api/actions/predict/[gameId]` | Predict which player wins |
| `GET /api/actions/result/[gameId]` | View completed game results |

Test Blinks via the [dial.to](https://dial.to) interstitial:
```
https://dial.to/?action=solana-action:https://YOUR_DOMAIN/api/actions/challenge/GAME_ID
```

---

## Configuration

All program IDs are centralized in `app/src/lib/constants.ts` and overridable via environment variables:

```bash
# Anchor prediction program
NEXT_PUBLIC_PREDICTION_PROGRAM_ID=...

# BOLT component program IDs (from `bolt build` output)
NEXT_PUBLIC_GRID_STATE_ID=...
NEXT_PUBLIC_PLAYER_STATE_ID=...
NEXT_PUBLIC_GAME_CONFIG_ID=...

# BOLT system program IDs (from `bolt build` output)
NEXT_PUBLIC_INIT_GAME_SYSTEM_ID=...
NEXT_PUBLIC_JOIN_GAME_SYSTEM_ID=...
NEXT_PUBLIC_CLAIM_CELL_SYSTEM_ID=...
NEXT_PUBLIC_END_GAME_SYSTEM_ID=...

# BOLT World
NEXT_PUBLIC_WORLD_INSTANCE_ID=0

# RPC endpoints
NEXT_PUBLIC_RPC_ENDPOINT=https://api.devnet.solana.com
NEXT_PUBLIC_MAGICBLOCK_RPC=https://devnet.magicblock.app
```

---

## Hackathon Tracks

| Track | Prize | How RESPAWN qualifies |
|-------|-------|-----------------------|
| **Overall** | $30,000 | Full-stack Solana dApp resurrecting on-chain gaming |
| **MagicBlock Gaming** | $5,000 | Real-time gameplay via BOLT ECS + Ephemeral Rollups |
| **OrbitFlare Blinks** | $1,200 | Game creation, challenges, and predictions all via Blinks |

---

## Team

Built for the Solana Graveyard Hack (Feb 12-27, 2026).

---

## License

MIT
