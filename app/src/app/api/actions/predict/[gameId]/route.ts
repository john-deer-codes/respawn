import {
  createActionHeaders,
  ActionGetResponse,
  ActionPostRequest,
  ActionPostResponse,
  createPostResponse,
} from "@solana/actions";
import {
  Connection,
  PublicKey,
  Transaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  APP_URL,
  RPC_ENDPOINT,
} from "@/lib/constants";
import { buildPlacePredictionIx, fetchPool } from "@/lib/anchor-instructions";

const headers = createActionHeaders();

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;

    // Fetch real pool data for odds
    let p1Total = "0";
    let p2Total = "0";
    try {
      const gameEntity = new PublicKey(gameId);
      const pool = await fetchPool(gameEntity);
      if (pool) {
        p1Total = (Number(pool.totalStakedPlayer1) / LAMPORTS_PER_SOL).toFixed(2);
        p2Total = (Number(pool.totalStakedPlayer2) / LAMPORTS_PER_SOL).toFixed(2);
      }
    } catch {
      // Fall back to defaults
    }

    const payload: ActionGetResponse = {
      type: "action",
      title: "RESPAWN - Predict Winner",
      icon: `${APP_URL}/logo.svg`,
      description:
        `Predict the winner of this RESPAWN battle and earn rewards!\n\n` +
        `Game: ${gameId.slice(0, 8)}...\n` +
        `Pool - Player 1: ${p1Total} SOL | Player 2: ${p2Total} SOL\n\n` +
        `Pick a side and stake your prediction. If your chosen player wins, ` +
        `you receive a proportional share of the losing side's pool.`,
      label: "Predict",
      links: {
        actions: [
          {
            type: "transaction",
            label: "Predict Player 1",
            href: `/api/actions/predict/${gameId}?side=1&amount={amount}`,
            parameters: [
              {
                name: "amount",
                label: "Prediction stake (SOL)",
                type: "number",
                required: true,
                min: 0.001,
                max: 100,
              },
            ],
          },
          {
            type: "transaction",
            label: "Predict Player 2",
            href: `/api/actions/predict/${gameId}?side=2&amount={amount}`,
            parameters: [
              {
                name: "amount",
                label: "Prediction stake (SOL)",
                type: "number",
                required: true,
                min: 0.001,
                max: 100,
              },
            ],
          },
        ],
      },
    };

    return Response.json(payload, { headers });
  } catch (error) {
    console.error("GET /api/actions/predict error:", error);
    return Response.json(
      { message: "Failed to build predict action" },
      { status: 500, headers }
    );
  }
};

export const OPTIONS = async () => Response.json(null, { headers });

export const POST = async (
  request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;
    const body: ActionPostRequest = await request.json();

    let account: PublicKey;
    try {
      account = new PublicKey(body.account);
    } catch {
      return Response.json(
        { message: "Invalid account public key" },
        { status: 400, headers }
      );
    }

    const url = new URL(request.url);
    const sideParam = url.searchParams.get("side");
    const amountParam = url.searchParams.get("amount");

    const side = sideParam ? parseInt(sideParam, 10) : 0;
    if (side !== 1 && side !== 2) {
      return Response.json(
        { message: "Side must be 1 (Player 1) or 2 (Player 2)" },
        { status: 400, headers }
      );
    }

    const amountSol = amountParam ? parseFloat(amountParam) : 0;
    if (isNaN(amountSol) || amountSol <= 0) {
      return Response.json(
        { message: "Prediction amount must be greater than 0" },
        { status: 400, headers }
      );
    }

    const amountLamports = Math.round(amountSol * LAMPORTS_PER_SOL);
    const gameEntity = new PublicKey(gameId);
    const connection = new Connection(RPC_ENDPOINT, "confirmed");

    // Build place_prediction instruction
    const predictionIx = await buildPlacePredictionIx(
      account,
      gameEntity,
      side,
      amountLamports,
    );

    const transaction = new Transaction().add(predictionIx);
    transaction.feePayer = account;
    transaction.recentBlockhash = (
      await connection.getLatestBlockhash()
    ).blockhash;

    const sideLabel = side === 1 ? "Player 1" : "Player 2";

    const payload: ActionPostResponse = await createPostResponse({
      fields: {
        type: "transaction",
        transaction,
        message: `Prediction placed! ${amountSol} SOL on ${sideLabel}. Good luck!`,
        links: {
          next: {
            type: "inline",
            action: {
              type: "action",
              title: "Prediction Placed!",
              icon: `${APP_URL}/logo.svg`,
              description:
                `You predicted ${sideLabel} will win with ${amountSol} SOL.\n\n` +
                `Watch the game live to see if your prediction pays off!`,
              label: "View Game",
              links: {
                actions: [
                  {
                    type: "external-link",
                    label: "Watch Game",
                    href: `${APP_URL}/game/${gameId}`,
                  },
                ],
              },
            },
          },
        },
      },
    });

    return Response.json(payload, { headers });
  } catch (error) {
    console.error("POST /api/actions/predict error:", error);
    return Response.json(
      { message: "Failed to build prediction transaction" },
      { status: 500, headers }
    );
  }
};
