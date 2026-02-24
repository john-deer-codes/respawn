# RESPAWN — LLM Handoff Prompt

Copy everything below the line and paste it as your first message to the new LLM session.

---

## CONTEXT

You are picking up development of **RESPAWN**, a Solana hackathon project located at:

```
/Users/cartel/development/solana/hackathons/graveyard/respawn/
```

**What is RESPAWN?** A social prediction gaming platform built on Solana where:
1. Two players compete in real-time territory capture on an 8x8 grid with SOL wagers
2. Spectators predict outcomes via a pari-mutuel prediction market
3. Everything is shareable via Solana Blinks (blockchain links) on Twitter/Discord
4. Game logic runs on MagicBlock ephemeral rollups (BOLT ECS) for low latency
5. Wagers and predictions settle on Solana mainnet/devnet via an Anchor program

**Hackathon**: Solana Graveyard Hack — submissions due Feb 27, 2026. Theme is "resurrect dead categories" (on-chain gaming + Blinks).

**Tracks targeted**: MagicBlock Gaming ($5K), OrbitFlare Blinks ($1.2K), Overall ($30K).

---

## WHAT HAS BEEN BUILT (current state)

The project is a monorepo with 80+ source files and ~6,800 lines of code. The Next.js app **builds successfully** (`npx next build` passes). Here is what exists:

### Fully Implemented (production-ready logic):

1. **BOLT ECS Game Programs** (`bolt/programs-ecs/`) — All Rust code complete:
   - 3 Components: `grid-state` (8x8 cells + territory counts), `player-state` (pubkeys, turns, move counts), `game-config` (wager, timer, status, winner)
   - 4 Systems: `init-game`, `join-game`, `claim-cell` (territory capture with adjacency flipping), `end-game` (winner by territory count)
   - **Problem**: All `declare_id!()` macros use placeholder strings like `"GridSTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"`. These are NOT valid Solana public keys. They will be replaced with real IDs after running `bolt build`.

2. **Anchor Prediction/Wager Program** (`anchor/programs/respawn-predictions/`) — All Rust code complete:
   - 3 State accounts: `GameEscrow` (PDA: `["escrow", game_entity]`), `PredictionPool` (PDA: `["prediction_pool", game_entity]`), `Prediction` (PDA: `["prediction", pool, predictor]`)
   - 7 Instructions: `create_game_escrow`, `match_wager`, `create_prediction_pool`, `place_prediction`, `resolve_game`, `claim_winnings`, `cancel_game`
   - Pari-mutuel payout math using u128 intermediate calculations
   - **Problem**: `declare_id!()` uses placeholder `"RspwnPredxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"` — not a valid key.

3. **React Hooks** (`app/src/hooks/`) — All implemented:
   - `use-game-state.ts` — Subscribes to on-chain GridState/PlayerState/GameConfig via `connection.onAccountChange`, decodes raw account data, merges into a `GameState` object
   - `use-game-actions.ts` — Builds and sends BOLT SDK transactions for `createGame`, `joinGame`, `claimCell`, `endGame`
   - `use-prediction-pool.ts` — Subscribes to PredictionPool account, calculates pari-mutuel odds
   - `use-bolt-world.ts` — Derives BOLT world PDA, checks existence, provides `initializeWorld()`

4. **Providers** (`app/src/providers/`) — All implemented:
   - `solana-provider.tsx` — Wallet adapter (Phantom)
   - `game-provider.tsx` — Game context with `isCreator`, `isMyTurn`, `myPlayer` derivations
   - `magic-block-provider.tsx` — Secondary connection to MagicBlock ephemeral rollup

5. **UI Components** (`app/src/components/`) — All implemented with dark cyberpunk theme:
   - `game/game-board.tsx` — 8x8 CSS grid with row/column labels
   - `game/game-cell.tsx` — Individual cells (empty/P1-green/P2-purple) with capture animations
   - `game/game-timer.tsx` — Countdown timer with progress bar and low-time warning
   - `game/game-score.tsx` — Territory score display with percentage bars
   - `prediction/prediction-panel.tsx` — Odds display, stake input, predict buttons
   - `lobby/game-list.tsx` — Active games list with status badges
   - `lobby/create-game-form.tsx` — Wager input, time limit selector
   - `share/result-card.tsx` — Wordle-style 8x8 emoji grid result card
   - `share/share-button.tsx` — Copy Blink URL / Share on Twitter

6. **Utilities** (`app/src/lib/`):
   - `constants.ts` — ALL program IDs centralized here, overridable via `NEXT_PUBLIC_*` env vars
   - `types.ts` — Full TypeScript types (GameState, PredictionPool, etc.)
   - `game-logic.ts` — Client-side game utilities (territory calc, adjacency, move validation, emoji grid builder)
   - `blink-utils.ts` — Blink URL builders, dial.to wrapper, Twitter share URL

7. **Crank Service** (`crank/src/`) — Structure complete:
   - `config.ts` — RPC endpoints, program IDs, keypair loading, minimal IDL
   - `game-watcher.ts` — Subscribes to GameConfig accounts, detects finished games
   - `prediction-resolver.ts` — Calls `resolve_game` to settle wagers
   - `timer-enforcer.ts` — Auto-ends expired games, triggers resolution
   - `index.ts` — Wires everything together with graceful shutdown

8. **Configuration**:
   - `README.md` — Comprehensive documentation
   - `.env.example` — All environment variables documented
   - `.gitignore` — Proper ignores for node_modules, .next, target, etc.
   - `package.json` — Workspace root with scripts for bolt/anchor/app/crank
   - Next.js builds successfully with Tailwind + Solana packages

### What Is NOT Done (placeholders / TODOs):

1. **Program IDs are all placeholders** — The single most critical gap:
   - `app/src/lib/constants.ts` has 8 placeholder IDs (`"11111111111111111111111111111111"` for all BOLT component/system IDs)
   - PREDICTION_PROGRAM_ID uses `"HDBCMJUy5hr3CH1D83s8wDFN8PqHPHz17mH3zP5Du2uW"` (a randomly generated valid key, not deployed)
   - All Rust `declare_id!()` use invalid placeholder strings
   - **Fix**: Run `bolt build` and `anchor build` to get real IDs, then update constants.ts and .env

2. **Blinks API routes use placeholder transactions** (4 routes):
   - `app/src/app/api/actions/create/route.ts` — Does a plain SOL transfer instead of calling `create_game_escrow` Anchor instruction. Has TODO at lines 113-120.
   - `app/src/app/api/actions/challenge/[gameId]/route.ts` — Hardcodes wager as "0.1 SOL", does plain transfer instead of `match_wager`. TODO at lines 112-120. Display values hardcoded at lines 47-48.
   - `app/src/app/api/actions/predict/[gameId]/route.ts` — Hardcodes odds ("1.5" / "0.8"), does plain transfer instead of `place_prediction`. TODO at lines 154-164.
   - `app/src/app/api/actions/result/[gameId]/route.ts` — All result data hardcoded (winner "Player 1", scores 38/26). TODO at lines 18-25.
   - **Fix**: Build and import the Anchor IDL, construct real program instructions in each POST handler, fetch real on-chain data in GET handlers.

3. **Game page uses demo data instead of hooks**:
   - `app/src/app/game/[gameId]/page.tsx` — Lines 14-25 create fake demo grid state. Timer values hardcoded. Does NOT use the `useGameState` or `useGameActions` hooks that are fully implemented.
   - **Fix**: Replace the demo state with `useGameState(gameId)` hook, wire `claimCell` to cell clicks, wire `useGameActions` for game interactions.

4. **Results page uses demo data**:
   - `app/src/app/results/[gameId]/page.tsx` — Lines 14-22 create fake results. Winner, scores, addresses all hardcoded.
   - **Fix**: Fetch real game result from on-chain accounts using the entity PDA.

5. **Create game form is not wired to on-chain tx**:
   - `app/src/components/lobby/create-game-form.tsx` — The `handleCreate` function (line 16) just does `console.log` and a fake delay.
   - **Fix**: Call `useGameActions().createGame(wagerLamports, timeLimit)` and redirect to the new game page.

6. **No tests exist** — Zero test files in the entire project.

7. **No deployment scripts** — Manual `bolt deploy` / `anchor deploy` steps only, documented in README.

8. **No .env file** — Only `.env.example` exists. Must be created manually.

---

## KEY FILES TO READ FIRST

Before doing anything, read these files to understand the project:

```
# Architecture overview
respawn/README.md

# All centralized program IDs and config — this is the source of truth
respawn/app/src/lib/constants.ts

# TypeScript types for the entire app
respawn/app/src/lib/types.ts

# Game logic (Rust) — this is the core gameplay
respawn/bolt/programs-ecs/systems/claim-cell/src/lib.rs

# Anchor program entry — all 7 wager/prediction instructions
respawn/anchor/programs/respawn-predictions/src/lib.rs

# The game page that needs wiring (biggest integration gap)
respawn/app/src/app/game/[gameId]/page.tsx

# The hooks that ARE ready but NOT wired into pages
respawn/app/src/hooks/use-game-state.ts
respawn/app/src/hooks/use-game-actions.ts

# Blinks API routes that need real Anchor instructions
respawn/app/src/app/api/actions/create/route.ts
respawn/app/src/app/api/actions/challenge/[gameId]/route.ts
```

---

## INSTALLED TOOLING

The development machine has:
- **Node.js** v24.13.0, npm 11.6.2
- **Rust** 1.93.0, Cargo 1.93.0
- **Solana CLI** 2.3.0
- **Anchor CLI** 0.32.1
- **BOLT CLI** 0.2.4 (installed via npm: `@magicblock-labs/bolt-cli`)

Next.js app dependencies are already installed (`respawn/app/node_modules/` exists).

---

## REFERENCE REPOS

Cloned into `respawn/../resources/` for reference patterns:

| Directory | What it demonstrates |
|-----------|---------------------|
| `resources/bolt-tic-tac-toe/` | BOLT ECS component/system patterns, React frontend integration, testing patterns |
| `resources/magicblock-engine-examples/` | Ephemeral rollup delegation/undelegation, `commit_and_undelegate_accounts` |
| `resources/solana-actions/` | Solana Blinks GET/POST handler patterns (see `examples/next-js/`) |
| `resources/starter-kits/` | BOLT project templates |

---

## WHAT TO DO NEXT (priority order)

### Priority 1: Build and Deploy Programs (blocks everything else)

```bash
# 1. Build BOLT programs to get real program IDs
cd /Users/cartel/development/solana/hackathons/graveyard/respawn/bolt
bolt build

# 2. Build Anchor program to get real program ID
cd /Users/cartel/development/solana/hackathons/graveyard/respawn/anchor
anchor build

# 3. Update declare_id!() in each Rust file with the real IDs from build output
# 4. Update app/src/lib/constants.ts with the real IDs (or set them in .env)
# 5. Rebuild both programs with the correct IDs
# 6. Deploy to devnet
solana config set --url devnet
cd bolt && bolt deploy
cd ../anchor && anchor deploy
```

**Note**: `bolt build` may require test fixtures. Check `resources/bolt-tic-tac-toe/tests/fixtures/` for `world.so` and `registry.json` that need to be copied to `bolt/tests/fixtures/`.

### Priority 2: Wire Game Page to On-Chain State

The hooks (`useGameState`, `useGameActions`) are fully implemented but the game page (`app/src/app/game/[gameId]/page.tsx`) uses fake demo data instead. Replace the demo state with the real hooks:

- Import and use `useGameState(gameId)` for live grid/player/config state
- Import and use `useGameActions()` for `claimCell`, `endGame`
- Wire cell click handler to `claimCell(entityPda, row, col)`
- Wire timer expiry to `endGame(entityPda)`
- Remove all `makeDemoGrid()` and hardcoded state

### Priority 3: Wire Create Game Form

The `CreateGameForm` component (`app/src/components/lobby/create-game-form.tsx`) has a `handleCreate` that only does `console.log`. Wire it to:
- Call `useGameActions().createGame(wagerLamports, timeLimit)`
- On success, redirect to `/game/[newEntityPda]`

### Priority 4: Wire Blinks API Routes to Anchor

Each API route in `app/src/app/api/actions/` currently builds a basic `SystemProgram.transfer` as a placeholder. Replace with real Anchor program instructions:

- **create/route.ts POST**: Build `create_game_escrow` instruction + BOLT `AddEntity` + `InitializeComponent` (x3) + `ApplySystem(init_game)`
- **challenge/[gameId]/route.ts GET**: Fetch escrow account to show real wager amount. POST: Build `match_wager` + `ApplySystem(join_game)`
- **predict/[gameId]/route.ts GET**: Fetch prediction pool for real odds. POST: Build `place_prediction`
- **result/[gameId]/route.ts GET**: Fetch escrow + pool + game config for real results

To build Anchor instructions in API routes without the full program loaded, use:
```typescript
import { PublicKey, TransactionInstruction } from "@solana/web3.js";
// Build instruction data manually using Anchor's instruction discriminator
// or import the generated IDL from anchor build output
```

### Priority 5: Wire Results Page

Replace demo data in `app/src/app/results/[gameId]/page.tsx` with real on-chain fetches.

### Priority 6: Write Tests

No tests exist. At minimum:
- `bolt/tests/respawn.ts` — BOLT system tests (init game, join, claim cells, end game)
- `anchor/tests/respawn-predictions.ts` — Anchor instruction tests (escrow lifecycle, prediction lifecycle)

### Priority 7: Polish for Demo

- Record a 3-minute demo video
- Ensure Blinks render correctly at `https://dial.to/?action=solana-action:YOUR_URL`
- Add a logo image at `app/public/logo.png` (Blinks icon)
- Final devnet deployment with working E2E flow

---

## PROJECT FILE TREE

```
respawn/
├── package.json                         # Workspace root (workspaces: app, crank)
├── .env.example                         # All env vars documented
├── .gitignore
├── README.md                            # Full project documentation
├── HANDOFF.md                           # This file
│
├── anchor/                              # Anchor prediction/wager program
│   ├── Anchor.toml
│   ├── Cargo.toml
│   └── programs/respawn-predictions/
│       ├── Cargo.toml
│       ├── Xargo.toml
│       └── src/
│           ├── lib.rs                   # 7 instructions
│           ├── errors.rs                # Error codes
│           ├── instructions/
│           │   ├── mod.rs
│           │   ├── create_game_escrow.rs
│           │   ├── match_wager.rs
│           │   ├── create_prediction_pool.rs
│           │   ├── place_prediction.rs
│           │   ├── resolve_game.rs
│           │   ├── claim_winnings.rs
│           │   └── cancel_game.rs
│           └── state/
│               ├── mod.rs
│               ├── game_escrow.rs
│               ├── prediction_pool.rs
│               └── prediction.rs
│
├── bolt/                                # BOLT ECS game programs
│   ├── Anchor.toml
│   ├── Cargo.toml
│   └── programs-ecs/
│       ├── components/
│       │   ├── grid-state/src/lib.rs    # 8x8 cell array + territory counts
│       │   ├── player-state/src/lib.rs  # Player pubkeys, turns, move counts
│       │   └── game-config/src/lib.rs   # Wager, timer, status, winner
│       └── systems/
│           ├── init-game/src/lib.rs     # Initialize game
│           ├── join-game/src/lib.rs     # Register opponent, start timer
│           ├── claim-cell/src/lib.rs    # Territory capture + flip logic
│           └── end-game/src/lib.rs      # Determine winner
│
├── app/                                 # Next.js 14 frontend
│   ├── package.json
│   ├── next.config.mjs
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   ├── postcss.config.mjs
│   ├── public/actions.json              # Blinks routing
│   └── src/
│       ├── app/
│       │   ├── layout.tsx               # Root layout + navbar
│       │   ├── globals.css              # Cyberpunk theme styles
│       │   ├── page.tsx                 # Landing/lobby
│       │   ├── create/page.tsx          # Create game
│       │   ├── game/[gameId]/page.tsx   # Live game (NEEDS WIRING)
│       │   ├── results/[gameId]/page.tsx# Results (NEEDS WIRING)
│       │   ├── actions.json/route.ts    # Blinks manifest
│       │   └── api/actions/
│       │       ├── create/route.ts      # Create game Blink (PLACEHOLDER TX)
│       │       ├── challenge/[gameId]/route.ts  # Challenge Blink (PLACEHOLDER TX)
│       │       ├── predict/[gameId]/route.ts    # Predict Blink (PLACEHOLDER TX)
│       │       └── result/[gameId]/route.ts     # Result Blink (PLACEHOLDER DATA)
│       ├── components/
│       │   ├── game/                    # GameBoard, GameCell, GameTimer, GameScore
│       │   ├── prediction/             # PredictionPanel
│       │   ├── lobby/                   # GameList, CreateGameForm
│       │   └── share/                   # ResultCard, ShareButton
│       ├── hooks/
│       │   ├── use-game-state.ts        # On-chain game state subscription (DONE)
│       │   ├── use-game-actions.ts      # BOLT SDK transaction builders (DONE)
│       │   ├── use-prediction-pool.ts   # Prediction pool subscription (DONE)
│       │   └── use-bolt-world.ts        # World PDA management (DONE)
│       ├── lib/
│       │   ├── constants.ts             # ALL program IDs here (PLACEHOLDER IDs)
│       │   ├── types.ts                 # TypeScript types
│       │   ├── game-logic.ts            # Client-side game utilities
│       │   └── blink-utils.ts           # Blink URL builders
│       └── providers/
│           ├── solana-provider.tsx       # Wallet adapter
│           ├── game-provider.tsx         # Game context
│           └── magic-block-provider.tsx  # MagicBlock ER connection
│
└── crank/                               # Automated resolution service
    ├── package.json
    ├── tsconfig.json
    ├── .env.example
    └── src/
        ├── index.ts                     # Entry point
        ├── config.ts                    # RPC + program config
        ├── game-watcher.ts              # Monitors game finishes
        ├── prediction-resolver.ts       # Settles wagers
        └── timer-enforcer.ts            # Auto-ends expired games
```

---

## IMPORTANT TECHNICAL DETAILS

### How BOLT ECS Works
- Each **component** (GridState, PlayerState, GameConfig) is its own Solana program with a unique program ID
- Each **system** (InitGame, JoinGame, ClaimCell, EndGame) is also its own program
- A **world** is a registry that ties entities to their components
- `AddEntity` creates a new entity (game instance)
- `InitializeComponent` attaches a component to an entity
- `ApplySystem` calls a system function that reads/writes component data
- Component data is stored at PDAs derived from `(entity_pubkey, component_program_id)`
- The BOLT SDK (`@magicblock-labs/bolt-sdk`) provides `FindWorldPda`, `FindComponentPda`, `AddEntity`, `InitializeComponent`, `ApplySystem`

### How the Prediction Market Works
- **GameEscrow**: Creator deposits wager → opponent matches → winner takes 2x pot (or refund on draw)
- **PredictionPool**: Spectators stake SOL on P1 or P2. Pari-mutuel: winners split the losing side's pool proportional to their individual stake
- **Crank**: After game ends on ephemeral rollup, state commits to mainnet. Crank detects this and calls `resolve_game` to settle escrow + pool. Then individual winners call `claim_winnings`.

### How Blinks Work
- `GET /api/actions/endpoint` returns metadata (title, description, icon, action buttons with parameters)
- `POST /api/actions/endpoint` receives the user's wallet public key in `body.account`, builds a transaction, returns it serialized
- The wallet signs and submits the transaction
- `actions.json` at the app root maps URL patterns to API endpoints
- Test via `https://dial.to/?action=solana-action:YOUR_URL`

### Design System
- Dark background: `#0a0a0a`
- Neon green (Player 1 / primary): `#39FF14`
- Solana purple (Player 2 / secondary): `#9945FF`
- Custom Tailwind theme in `app/tailwind.config.ts`
- Custom CSS classes in `app/src/app/globals.css`: `btn-neon`, `btn-purple`, `card-dark`, `cell-p1`, `cell-p2`, etc.

---

## COMMANDS REFERENCE

```bash
# Frontend
cd respawn/app && npm run dev          # Start dev server (localhost:3000)
cd respawn/app && npx next build       # Production build (should pass)

# BOLT
cd respawn/bolt && bolt build          # Compile BOLT programs
cd respawn/bolt && bolt test           # Run BOLT tests
cd respawn/bolt && bolt deploy         # Deploy to devnet

# Anchor
cd respawn/anchor && anchor build      # Compile Anchor program
cd respawn/anchor && anchor test       # Run Anchor tests
cd respawn/anchor && anchor deploy     # Deploy to devnet

# Crank
cd respawn/crank && npm install && npm start   # Start crank service

# Solana
solana config set --url devnet         # Switch to devnet
solana airdrop 5                       # Get test SOL
solana address                         # Show wallet address
```
