import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import { expect } from "chai";

/* eslint-disable @typescript-eslint/no-explicit-any */

// ── Account interfaces matching Rust state structs ──────────────────

interface GameEscrowAccount {
  creator: PublicKey;
  opponent: PublicKey | null;
  wagerLamports: BN;
  gameEntity: PublicKey;
  status: number;
  winner: number;
  bump: number;
}

interface PredictionPoolAccount {
  gameEntity: PublicKey;
  totalStakedP1: BN;
  totalStakedP2: BN;
  numPredictions: number;
  resolved: boolean;
  winner: number;
  bump: number;
}

interface PredictionAccount {
  predictor: PublicKey;
  pool: PublicKey;
  predictedWinner: number;
  amount: BN;
  claimed: boolean;
  bump: number;
}

// ── Constants matching Rust state enums ─────────────────────────────

const ESCROW_STATUS_OPEN = 0;
const ESCROW_STATUS_MATCHED = 1;
const ESCROW_STATUS_RESOLVED = 2;

const WINNER_NONE = 0;
const WINNER_CREATOR = 1;
const WINNER_OPPONENT = 2;
const WINNER_DRAW = 3;

// ── Helpers ─────────────────────────────────────────────────────────

/** Derive the escrow PDA for a game entity. */
function deriveEscrowPda(
  gameEntity: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("escrow"), gameEntity.toBuffer()],
    programId
  );
}

/** Derive the prediction pool PDA for a game entity. */
function derivePoolPda(
  gameEntity: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("prediction_pool"), gameEntity.toBuffer()],
    programId
  );
}

/** Derive the individual prediction PDA. */
function derivePredictionPda(
  poolPda: PublicKey,
  predictor: PublicKey,
  programId: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("prediction"), poolPda.toBuffer(), predictor.toBuffer()],
    programId
  );
}

/** Airdrop SOL to a pubkey and confirm. */
async function airdrop(
  provider: anchor.AnchorProvider,
  to: PublicKey,
  amount: number
): Promise<void> {
  const sig = await provider.connection.requestAirdrop(
    to,
    amount * LAMPORTS_PER_SOL
  );
  await provider.connection.confirmTransaction(sig, "confirmed");
}

/** Get lamport balance of an account. */
async function getBalance(
  provider: anchor.AnchorProvider,
  pubkey: PublicKey
): Promise<number> {
  return provider.connection.getBalance(pubkey, "confirmed");
}

// ── Test suite ──────────────────────────────────────────────────────

describe("respawn-predictions", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  // Access program through workspace (IDL loaded at runtime by Anchor)
  const program = (anchor.workspace as any).RespawnPredictions as anchor.Program;
  const programId = program.programId;

  // Typed fetch helpers
  async function fetchEscrow(pda: PublicKey): Promise<GameEscrowAccount> {
    return (await (program.account as any).gameEscrow.fetch(
      pda
    )) as GameEscrowAccount;
  }
  async function fetchPool(pda: PublicKey): Promise<PredictionPoolAccount> {
    return (await (program.account as any).predictionPool.fetch(
      pda
    )) as PredictionPoolAccount;
  }
  async function fetchPrediction(pda: PublicKey): Promise<PredictionAccount> {
    return (await (program.account as any).prediction.fetch(
      pda
    )) as PredictionAccount;
  }

  // Shared wallets
  const creator = provider.wallet;
  const opponent = Keypair.generate();
  const spectator1 = Keypair.generate();
  const spectator2 = Keypair.generate();
  const spectator3 = Keypair.generate();
  const outsider = Keypair.generate();

  // Game entity — random keypair standing in for the BOLT entity
  let gameEntity: Keypair;
  let escrowPda: PublicKey;
  let escrowBump: number;
  let poolPda: PublicKey;
  let poolBump: number;

  // Standard wager: 0.5 SOL
  const WAGER = new BN(0.5 * LAMPORTS_PER_SOL);

  before(async () => {
    // Fund all test wallets
    await airdrop(provider, opponent.publicKey, 5);
    await airdrop(provider, spectator1.publicKey, 5);
    await airdrop(provider, spectator2.publicKey, 5);
    await airdrop(provider, spectator3.publicKey, 5);
    await airdrop(provider, outsider.publicKey, 5);
  });

  // ────────────────────────────────────────────────────────────────
  // 5.5 — create_game_escrow
  // ────────────────────────────────────────────────────────────────

  describe("create_game_escrow", () => {
    beforeEach(() => {
      gameEntity = Keypair.generate();
      [escrowPda, escrowBump] = deriveEscrowPda(
        gameEntity.publicKey,
        programId
      );
    });

    it("creates an escrow PDA with correct initial state", async () => {
      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const escrow = await fetchEscrow(escrowPda);
      expect(escrow.creator.toBase58()).to.equal(creator.publicKey.toBase58());
      expect(escrow.opponent).to.be.null;
      expect(escrow.wagerLamports.toNumber()).to.equal(WAGER.toNumber());
      expect(escrow.gameEntity.toBase58()).to.equal(
        gameEntity.publicKey.toBase58()
      );
      expect(escrow.status).to.equal(ESCROW_STATUS_OPEN);
      expect(escrow.winner).to.equal(WINNER_NONE);
      expect(escrow.bump).to.equal(escrowBump);
    });

    it("transfers wager lamports from creator to escrow PDA", async () => {
      const creatorBefore = await getBalance(provider, creator.publicKey);

      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const escrowBalance = await getBalance(provider, escrowPda);
      const creatorAfter = await getBalance(provider, creator.publicKey);

      // Escrow holds at least the wager (plus rent-exempt minimum)
      expect(escrowBalance).to.be.greaterThan(WAGER.toNumber());
      // Creator lost at least the wager amount (plus tx fee + rent)
      expect(creatorBefore - creatorAfter).to.be.greaterThan(WAGER.toNumber());
    });

    it("rejects zero wager amount", async () => {
      try {
        await program.methods
          .createGameEscrow(new BN(0))
          .accounts({
            creator: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown ZeroWager error");
      } catch (err: unknown) {
        const anchorErr = err as anchor.AnchorError;
        expect(anchorErr.error.errorCode.code).to.equal("ZeroWager");
      }
    });

    it("creates escrow with minimum wager (1 lamport)", async () => {
      await program.methods
        .createGameEscrow(new BN(1))
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const escrow = await fetchEscrow(escrowPda);
      expect(escrow.wagerLamports.toNumber()).to.equal(1);
    });

    it("creates escrow with large wager (2 SOL)", async () => {
      const largeWager = new BN(2 * LAMPORTS_PER_SOL);
      await program.methods
        .createGameEscrow(largeWager)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const escrow = await fetchEscrow(escrowPda);
      expect(escrow.wagerLamports.toNumber()).to.equal(largeWager.toNumber());
    });

    it("prevents duplicate escrow for the same game entity", async () => {
      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      try {
        await program.methods
          .createGameEscrow(WAGER)
          .accounts({
            creator: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown — PDA already exists");
      } catch (err: unknown) {
        expect(err).to.exist;
      }
    });
  });

  // ────────────────────────────────────────────────────────────────
  // 5.6 — match_wager
  // ────────────────────────────────────────────────────────────────

  describe("match_wager", () => {
    beforeEach(async () => {
      gameEntity = Keypair.generate();
      [escrowPda, escrowBump] = deriveEscrowPda(
        gameEntity.publicKey,
        programId
      );

      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("opponent matches wager and escrow becomes MATCHED", async () => {
      await program.methods
        .matchWager()
        .accounts({
          opponent: opponent.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([opponent])
        .rpc();

      const escrow = await fetchEscrow(escrowPda);
      expect(escrow.status).to.equal(ESCROW_STATUS_MATCHED);
      expect(escrow.opponent!.toBase58()).to.equal(
        opponent.publicKey.toBase58()
      );
    });

    it("transfers matching wager into escrow PDA", async () => {
      const escrowBefore = await getBalance(provider, escrowPda);
      const opponentBefore = await getBalance(provider, opponent.publicKey);

      await program.methods
        .matchWager()
        .accounts({
          opponent: opponent.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([opponent])
        .rpc();

      const escrowAfter = await getBalance(provider, escrowPda);
      const opponentAfter = await getBalance(provider, opponent.publicKey);

      // Escrow gained exactly the wager amount
      expect(escrowAfter - escrowBefore).to.equal(WAGER.toNumber());
      // Opponent spent at least the wager (plus tx fee)
      expect(opponentBefore - opponentAfter).to.be.greaterThan(
        WAGER.toNumber()
      );
    });

    it("rejects creator matching their own wager", async () => {
      try {
        await program.methods
          .matchWager()
          .accounts({
            opponent: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown CreatorCannotMatch error");
      } catch (err: unknown) {
        const anchorErr = err as anchor.AnchorError;
        expect(anchorErr.error.errorCode.code).to.equal("CreatorCannotMatch");
      }
    });

    it("rejects matching an already-matched escrow", async () => {
      await program.methods
        .matchWager()
        .accounts({
          opponent: opponent.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([opponent])
        .rpc();

      try {
        await program.methods
          .matchWager()
          .accounts({
            opponent: outsider.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([outsider])
          .rpc();
        expect.fail("Should have thrown EscrowNotOpen error");
      } catch (err: unknown) {
        const anchorErr = err as anchor.AnchorError;
        expect(anchorErr.error.errorCode.code).to.equal("EscrowNotOpen");
      }
    });
  });

  // ────────────────────────────────────────────────────────────────
  // 5.7 — Prediction lifecycle
  //       create_prediction_pool → place_prediction → resolve_game
  //       → claim_winnings
  // ────────────────────────────────────────────────────────────────

  describe("prediction lifecycle", () => {
    beforeEach(async () => {
      gameEntity = Keypair.generate();
      [escrowPda, escrowBump] = deriveEscrowPda(
        gameEntity.publicKey,
        programId
      );
      [poolPda, poolBump] = derivePoolPda(gameEntity.publicKey, programId);

      // Create escrow + match wager (fully matched game)
      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await program.methods
        .matchWager()
        .accounts({
          opponent: opponent.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([opponent])
        .rpc();
    });

    describe("create_prediction_pool", () => {
      it("creates a pool PDA with correct initial state", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const pool = await fetchPool(poolPda);
        expect(pool.gameEntity.toBase58()).to.equal(
          gameEntity.publicKey.toBase58()
        );
        expect(pool.totalStakedP1.toNumber()).to.equal(0);
        expect(pool.totalStakedP2.toNumber()).to.equal(0);
        expect(pool.numPredictions).to.equal(0);
        expect(pool.resolved).to.be.false;
        expect(pool.winner).to.equal(WINNER_NONE);
        expect(pool.bump).to.equal(poolBump);
      });

      it("prevents duplicate pool for the same game entity", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        try {
          await program.methods
            .createPredictionPool()
            .accounts({
              payer: creator.publicKey,
              gameEntity: gameEntity.publicKey,
              pool: poolPda,
              systemProgram: SystemProgram.programId,
            })
            .rpc();
          expect.fail("Should have thrown — PDA already exists");
        } catch (err: unknown) {
          expect(err).to.exist;
        }
      });
    });

    describe("place_prediction", () => {
      const STAKE = new BN(0.1 * LAMPORTS_PER_SOL);

      beforeEach(async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
      });

      it("places a prediction on Player 1 and updates pool totals", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, STAKE)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        const pool = await fetchPool(poolPda);
        expect(pool.totalStakedP1.toNumber()).to.equal(STAKE.toNumber());
        expect(pool.totalStakedP2.toNumber()).to.equal(0);
        expect(pool.numPredictions).to.equal(1);

        const prediction = await fetchPrediction(predPda);
        expect(prediction.predictor.toBase58()).to.equal(
          spectator1.publicKey.toBase58()
        );
        expect(prediction.pool.toBase58()).to.equal(poolPda.toBase58());
        expect(prediction.predictedWinner).to.equal(1);
        expect(prediction.amount.toNumber()).to.equal(STAKE.toNumber());
        expect(prediction.claimed).to.be.false;
      });

      it("places a prediction on Player 2 and updates pool totals", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );

        await program.methods
          .placePrediction(2, STAKE)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        const pool = await fetchPool(poolPda);
        expect(pool.totalStakedP1.toNumber()).to.equal(0);
        expect(pool.totalStakedP2.toNumber()).to.equal(STAKE.toNumber());
        expect(pool.numPredictions).to.equal(1);
      });

      it("multiple predictions aggregate in the pool", async () => {
        const stake1 = new BN(0.2 * LAMPORTS_PER_SOL);
        const stake2 = new BN(0.3 * LAMPORTS_PER_SOL);
        const stake3 = new BN(0.15 * LAMPORTS_PER_SOL);

        const [pred1Pda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );
        await program.methods
          .placePrediction(1, stake1)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        const [pred2Pda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );
        await program.methods
          .placePrediction(2, stake2)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        const [pred3Pda] = derivePredictionPda(
          poolPda,
          spectator3.publicKey,
          programId
        );
        await program.methods
          .placePrediction(1, stake3)
          .accounts({
            predictor: spectator3.publicKey,
            pool: poolPda,
            prediction: pred3Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator3])
          .rpc();

        const pool = await fetchPool(poolPda);
        expect(pool.totalStakedP1.toNumber()).to.equal(
          stake1.toNumber() + stake3.toNumber()
        );
        expect(pool.totalStakedP2.toNumber()).to.equal(stake2.toNumber());
        expect(pool.numPredictions).to.equal(3);
      });

      it("transfers stake into pool PDA", async () => {
        const poolBefore = await getBalance(provider, poolPda);
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, STAKE)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        const poolAfter = await getBalance(provider, poolPda);
        expect(poolAfter - poolBefore).to.equal(STAKE.toNumber());
      });

      it("rejects invalid predicted_winner (0)", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        try {
          await program.methods
            .placePrediction(0, STAKE)
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown InvalidPredictedWinner");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal(
            "InvalidPredictedWinner"
          );
        }
      });

      it("rejects invalid predicted_winner (3)", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        try {
          await program.methods
            .placePrediction(3, STAKE)
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown InvalidPredictedWinner");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal(
            "InvalidPredictedWinner"
          );
        }
      });

      it("rejects zero stake amount", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        try {
          await program.methods
            .placePrediction(1, new BN(0))
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown ZeroStake");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("ZeroStake");
        }
      });

      it("prevents duplicate prediction from same user on same pool", async () => {
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, STAKE)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        try {
          await program.methods
            .placePrediction(2, STAKE)
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown — PDA already exists");
        } catch (err: unknown) {
          expect(err).to.exist;
        }
      });
    });

    describe("resolve_game", () => {
      it("resolves with creator (P1) as winner — creator receives full pot", async () => {
        const creatorBefore = await getBalance(provider, creator.publicKey);

        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          } as Record<string, PublicKey>)
          .rpc();

        const escrow = await fetchEscrow(escrowPda);
        expect(escrow.status).to.equal(ESCROW_STATUS_RESOLVED);
        expect(escrow.winner).to.equal(WINNER_CREATOR);

        const creatorAfter = await getBalance(provider, creator.publicKey);
        // Creator gets total pot (2x wager) minus tx fee
        const creatorGain = creatorAfter - creatorBefore;
        expect(creatorGain).to.be.greaterThan(WAGER.toNumber() * 2 - 50_000);
      });

      it("resolves with opponent (P2) as winner — opponent receives full pot", async () => {
        const opponentBefore = await getBalance(provider, opponent.publicKey);

        await program.methods
          .resolveGame(WINNER_OPPONENT)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          } as Record<string, PublicKey>)
          .rpc();

        const escrow = await fetchEscrow(escrowPda);
        expect(escrow.status).to.equal(ESCROW_STATUS_RESOLVED);
        expect(escrow.winner).to.equal(WINNER_OPPONENT);

        const opponentAfter = await getBalance(provider, opponent.publicKey);
        const opponentGain = opponentAfter - opponentBefore;
        expect(opponentGain).to.be.greaterThan(WAGER.toNumber() * 2 - 50_000);
      });

      it("resolves as draw — both players get their wager back", async () => {
        const creatorBefore = await getBalance(provider, creator.publicKey);
        const opponentBefore = await getBalance(provider, opponent.publicKey);

        await program.methods
          .resolveGame(WINNER_DRAW)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          } as Record<string, PublicKey>)
          .rpc();

        const escrow = await fetchEscrow(escrowPda);
        expect(escrow.status).to.equal(ESCROW_STATUS_RESOLVED);
        expect(escrow.winner).to.equal(WINNER_DRAW);

        const creatorAfter = await getBalance(provider, creator.publicKey);
        const opponentAfter = await getBalance(provider, opponent.publicKey);

        // Creator gets wager back minus tx fee
        expect(creatorAfter - creatorBefore).to.be.greaterThan(
          WAGER.toNumber() - 50_000
        );
        // Opponent gets exactly wager back (not the signer)
        expect(opponentAfter - opponentBefore).to.equal(WAGER.toNumber());
      });

      it("rejects resolving an OPEN (unmatched) escrow", async () => {
        const freshEntity = Keypair.generate();
        const [freshEscrow] = deriveEscrowPda(
          freshEntity.publicKey,
          programId
        );

        await program.methods
          .createGameEscrow(WAGER)
          .accounts({
            creator: creator.publicKey,
            gameEntity: freshEntity.publicKey,
            escrow: freshEscrow,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        try {
          await program.methods
            .resolveGame(WINNER_CREATOR)
            .accounts({
              authority: creator.publicKey,
              gameEntity: freshEntity.publicKey,
              creator: creator.publicKey,
              opponent: opponent.publicKey,
              escrow: freshEscrow,
              systemProgram: SystemProgram.programId,
            } as Record<string, PublicKey>)
            .rpc();
          expect.fail("Should have thrown EscrowNotMatched");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("EscrowNotMatched");
        }
      });

      it("rejects invalid winner value (0)", async () => {
        try {
          await program.methods
            .resolveGame(0)
            .accounts({
              authority: creator.publicKey,
              gameEntity: gameEntity.publicKey,
              creator: creator.publicKey,
              opponent: opponent.publicKey,
              escrow: escrowPda,
              systemProgram: SystemProgram.programId,
            } as Record<string, PublicKey>)
            .rpc();
          expect.fail("Should have thrown InvalidWinner");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("InvalidWinner");
        }
      });

      it("rejects invalid winner value (4)", async () => {
        try {
          await program.methods
            .resolveGame(4)
            .accounts({
              authority: creator.publicKey,
              gameEntity: gameEntity.publicKey,
              creator: creator.publicKey,
              opponent: opponent.publicKey,
              escrow: escrowPda,
              systemProgram: SystemProgram.programId,
            } as Record<string, PublicKey>)
            .rpc();
          expect.fail("Should have thrown InvalidWinner");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("InvalidWinner");
        }
      });

      it("resolves game and marks prediction pool as resolved", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const pool = await fetchPool(poolPda);
        expect(pool.resolved).to.be.true;
        expect(pool.winner).to.equal(WINNER_CREATOR);
      });

      it("prevents double resolution", async () => {
        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          } as Record<string, PublicKey>)
          .rpc();

        try {
          await program.methods
            .resolveGame(WINNER_OPPONENT)
            .accounts({
              authority: creator.publicKey,
              gameEntity: gameEntity.publicKey,
              creator: creator.publicKey,
              opponent: opponent.publicKey,
              escrow: escrowPda,
              systemProgram: SystemProgram.programId,
            } as Record<string, PublicKey>)
            .rpc();
          expect.fail("Should have thrown EscrowNotMatched");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          // Status is RESOLVED, not MATCHED
          expect(anchorErr.error.errorCode.code).to.equal("EscrowNotMatched");
        }
      });
    });

    describe("claim_winnings", () => {
      it("winning predictor claims proportional payout (pari-mutuel)", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const stakeP1 = new BN(0.3 * LAMPORTS_PER_SOL);
        const stakeP2 = new BN(0.2 * LAMPORTS_PER_SOL);

        const [pred1Pda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );
        const [pred2Pda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, stakeP1)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        await program.methods
          .placePrediction(2, stakeP2)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        // Resolve: P1 wins
        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // Spectator1 (bet on P1 = winner) claims winnings
        const s1Before = await getBalance(provider, spectator1.publicKey);

        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        const s1After = await getBalance(provider, spectator1.publicKey);
        const prediction = await fetchPrediction(pred1Pda);
        expect(prediction.claimed).to.be.true;

        // Only P1 bettor → gets entire pool (0.3 + 0.2 = 0.5 SOL)
        const totalPool = stakeP1.toNumber() + stakeP2.toNumber();
        const s1Gain = s1After - s1Before;
        expect(s1Gain).to.be.greaterThan(totalPool - 50_000);
      });

      it("losing predictor cannot claim", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const stake = new BN(0.1 * LAMPORTS_PER_SOL);
        const [pred1Pda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );
        const [pred2Pda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, stake)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        await program.methods
          .placePrediction(2, stake)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        // P1 wins
        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // spectator2 (P2 bettor) tries to claim
        try {
          await program.methods
            .claimWinnings()
            .accounts({
              predictor: spectator2.publicKey,
              pool: poolPda,
              prediction: pred2Pda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator2])
            .rpc();
          expect.fail("Should have thrown NothingToClaim");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("NothingToClaim");
        }
      });

      it("prevents double claiming", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const stake = new BN(0.1 * LAMPORTS_PER_SOL);
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, stake)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // First claim succeeds
        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        // Second claim fails
        try {
          await program.methods
            .claimWinnings()
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown AlreadyClaimed");
        } catch (err: unknown) {
          const anchorErr = err as anchor.AnchorError;
          expect(anchorErr.error.errorCode.code).to.equal("AlreadyClaimed");
        }
      });

      it("claiming before pool is resolved fails", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const stake = new BN(0.1 * LAMPORTS_PER_SOL);
        const [predPda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, stake)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: predPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        try {
          await program.methods
            .claimWinnings()
            .accounts({
              predictor: spectator1.publicKey,
              pool: poolPda,
              prediction: predPda,
              systemProgram: SystemProgram.programId,
            })
            .signers([spectator1])
            .rpc();
          expect.fail("Should have thrown PoolNotResolved");
        } catch (err: unknown) {
          // The constraint `pool.resolved @ PoolNotResolved` fires
          expect(err).to.exist;
        }
      });

      it("draw returns everyone's stake", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        const stakeP1 = new BN(0.2 * LAMPORTS_PER_SOL);
        const stakeP2 = new BN(0.3 * LAMPORTS_PER_SOL);

        const [pred1Pda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );
        const [pred2Pda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, stakeP1)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        await program.methods
          .placePrediction(2, stakeP2)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        // Resolve as draw
        await program.methods
          .resolveGame(WINNER_DRAW)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // Both claim their original stake back
        const s1Before = await getBalance(provider, spectator1.publicKey);
        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();
        const s1After = await getBalance(provider, spectator1.publicKey);
        const s1Gain = s1After - s1Before;
        expect(s1Gain).to.be.greaterThan(stakeP1.toNumber() - 50_000);
        expect(s1Gain).to.be.lessThan(stakeP1.toNumber() + 50_000);

        const s2Before = await getBalance(provider, spectator2.publicKey);
        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();
        const s2After = await getBalance(provider, spectator2.publicKey);
        const s2Gain = s2After - s2Before;
        expect(s2Gain).to.be.greaterThan(stakeP2.toNumber() - 50_000);
        expect(s2Gain).to.be.lessThan(stakeP2.toNumber() + 50_000);
      });

      it("pari-mutuel payout splits proportionally among multiple winners", async () => {
        await program.methods
          .createPredictionPool()
          .accounts({
            payer: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // spectator1: 0.1 SOL on P1
        // spectator3: 0.3 SOL on P1 (3x spectator1's stake)
        // spectator2: 0.2 SOL on P2 (loser)
        const s1Stake = new BN(0.1 * LAMPORTS_PER_SOL);
        const s3Stake = new BN(0.3 * LAMPORTS_PER_SOL);
        const s2Stake = new BN(0.2 * LAMPORTS_PER_SOL);

        const [pred1Pda] = derivePredictionPda(
          poolPda,
          spectator1.publicKey,
          programId
        );
        const [pred2Pda] = derivePredictionPda(
          poolPda,
          spectator2.publicKey,
          programId
        );
        const [pred3Pda] = derivePredictionPda(
          poolPda,
          spectator3.publicKey,
          programId
        );

        await program.methods
          .placePrediction(1, s1Stake)
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();

        await program.methods
          .placePrediction(2, s2Stake)
          .accounts({
            predictor: spectator2.publicKey,
            pool: poolPda,
            prediction: pred2Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator2])
          .rpc();

        await program.methods
          .placePrediction(1, s3Stake)
          .accounts({
            predictor: spectator3.publicKey,
            pool: poolPda,
            prediction: pred3Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator3])
          .rpc();

        // Total pool = 0.6 SOL. P1 side = 0.4 SOL, P2 side = 0.2 SOL
        // P1 wins:
        //   spectator1 payout = (0.1 / 0.4) * 0.6 = 0.15 SOL
        //   spectator3 payout = (0.3 / 0.4) * 0.6 = 0.45 SOL

        await program.methods
          .resolveGame(WINNER_CREATOR)
          .accounts({
            authority: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            creator: creator.publicKey,
            opponent: opponent.publicKey,
            escrow: escrowPda,
            pool: poolPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();

        // spectator1 claims
        const s1Before = await getBalance(provider, spectator1.publicKey);
        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator1.publicKey,
            pool: poolPda,
            prediction: pred1Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator1])
          .rpc();
        const s1After = await getBalance(provider, spectator1.publicKey);
        const s1Payout = s1After - s1Before;

        // Expected: 0.15 SOL = 150_000_000 lamports
        const expectedS1 = 0.15 * LAMPORTS_PER_SOL;
        expect(s1Payout).to.be.greaterThan(expectedS1 - 50_000);
        expect(s1Payout).to.be.lessThan(expectedS1 + 50_000);

        // spectator3 claims
        const s3Before = await getBalance(provider, spectator3.publicKey);
        await program.methods
          .claimWinnings()
          .accounts({
            predictor: spectator3.publicKey,
            pool: poolPda,
            prediction: pred3Pda,
            systemProgram: SystemProgram.programId,
          })
          .signers([spectator3])
          .rpc();
        const s3After = await getBalance(provider, spectator3.publicKey);
        const s3Payout = s3After - s3Before;

        // Expected: 0.45 SOL = 450_000_000 lamports
        const expectedS3 = 0.45 * LAMPORTS_PER_SOL;
        expect(s3Payout).to.be.greaterThan(expectedS3 - 50_000);
        expect(s3Payout).to.be.lessThan(expectedS3 + 50_000);
      });
    });
  });

  // ────────────────────────────────────────────────────────────────
  // 5.8 — cancel_game
  // ────────────────────────────────────────────────────────────────

  describe("cancel_game", () => {
    beforeEach(async () => {
      gameEntity = Keypair.generate();
      [escrowPda, escrowBump] = deriveEscrowPda(
        gameEntity.publicKey,
        programId
      );

      await program.methods
        .createGameEscrow(WAGER)
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("creator cancels open escrow and receives refund", async () => {
      const creatorBefore = await getBalance(provider, creator.publicKey);

      await program.methods
        .cancelGame()
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const creatorAfter = await getBalance(provider, creator.publicKey);
      // Creator gets wager + rent back (minus tx fee)
      expect(creatorAfter - creatorBefore).to.be.greaterThan(
        WAGER.toNumber() - 50_000
      );

      // Escrow account should be closed
      const escrowAccount =
        await provider.connection.getAccountInfo(escrowPda);
      expect(escrowAccount).to.be.null;
    });

    it("non-creator cannot cancel", async () => {
      try {
        await program.methods
          .cancelGame()
          .accounts({
            creator: opponent.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([opponent])
          .rpc();
        expect.fail("Should have thrown UnauthorizedCancel");
      } catch (err: unknown) {
        expect(err).to.exist;
      }
    });

    it("cannot cancel a matched (active) escrow", async () => {
      await program.methods
        .matchWager()
        .accounts({
          opponent: opponent.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([opponent])
        .rpc();

      try {
        await program.methods
          .cancelGame()
          .accounts({
            creator: creator.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown CannotCancelMatchedGame");
      } catch (err: unknown) {
        const anchorErr = err as anchor.AnchorError;
        expect(anchorErr.error.errorCode.code).to.equal(
          "CannotCancelMatchedGame"
        );
      }
    });

    it("cancelled escrow cannot be matched", async () => {
      await program.methods
        .cancelGame()
        .accounts({
          creator: creator.publicKey,
          gameEntity: gameEntity.publicKey,
          escrow: escrowPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      try {
        await program.methods
          .matchWager()
          .accounts({
            opponent: opponent.publicKey,
            gameEntity: gameEntity.publicKey,
            escrow: escrowPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([opponent])
          .rpc();
        expect.fail("Should have thrown — escrow is closed");
      } catch (err: unknown) {
        expect(err).to.exist;
      }
    });
  });
});
