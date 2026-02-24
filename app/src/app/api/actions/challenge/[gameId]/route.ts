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
import { BN } from "@coral-xyz/anchor";
import {
  FindWorldPda,
  ApplySystem,
} from "@magicblock-labs/bolt-sdk";
import {
  APP_URL,
  RPC_ENDPOINT,
  WORLD_INSTANCE_ID,
  PLAYER_STATE_COMPONENT_ID,
  GAME_CONFIG_COMPONENT_ID,
  JOIN_GAME_SYSTEM_ID,
} from "@/lib/constants";
import { buildMatchWagerIx, fetchEscrow } from "@/lib/anchor-instructions";

const headers = createActionHeaders();

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;

    // Fetch real escrow data for wager amount
    let wagerDisplay = "? ";
    let timeLimitDisplay = "2 min";
    try {
      const gameEntity = new PublicKey(gameId);
      const escrow = await fetchEscrow(gameEntity);
      if (escrow) {
        wagerDisplay = (Number(escrow.wagerLamports) / LAMPORTS_PER_SOL).toFixed(2);
      }
    } catch {
      // Fall back to placeholder
    }

    const payload: ActionGetResponse = {
      type: "action",
      title: "RESPAWN - Accept Challenge",
      icon: `${APP_URL}/logo.svg`,
      description:
        `You've been challenged to a RESPAWN battle!\n\n` +
        `Wager: ${wagerDisplay} SOL\n` +
        `Time Limit: ${timeLimitDisplay}\n` +
        `Game ID: ${gameId.slice(0, 8)}...\n\n` +
        `Match the wager to accept. Your SOL is held in escrow until the ` +
        `game ends. Winner takes all.`,
      label: "Accept Challenge",
      links: {
        actions: [
          {
            type: "transaction",
            label: "Accept Challenge",
            href: `/api/actions/challenge/${gameId}`,
          },
        ],
      },
    };

    return Response.json(payload, { headers });
  } catch (error) {
    console.error("GET /api/actions/challenge error:", error);
    return Response.json(
      { message: "Failed to build challenge action" },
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

    const gameEntity = new PublicKey(gameId);
    const connection = new Connection(RPC_ENDPOINT, "confirmed");
    const worldPda = FindWorldPda({ worldId: new BN(parseInt(WORLD_INSTANCE_ID, 10)) });

    // 1. Build match_wager instruction (Anchor)
    const matchWagerIx = await buildMatchWagerIx(account, gameEntity);

    // 2. Build join_game system call (BOLT)
    const joinGameIx = await ApplySystem({
      authority: account,
      systemId: JOIN_GAME_SYSTEM_ID,
      world: worldPda,
      entities: [
        {
          entity: gameEntity,
          components: [
            { componentId: PLAYER_STATE_COMPONENT_ID },
            { componentId: GAME_CONFIG_COMPONENT_ID },
          ],
        },
      ],
    });

    // 3. Assemble transaction
    const transaction = new Transaction()
      .add(matchWagerIx)
      .add(joinGameIx.instruction);

    transaction.feePayer = account;
    transaction.recentBlockhash = (
      await connection.getLatestBlockhash()
    ).blockhash;

    const payload: ActionPostResponse = await createPostResponse({
      fields: {
        type: "transaction",
        transaction,
        message:
          "Challenge accepted! Entering the battlefield. May the best commander win.",
        links: {
          next: {
            type: "inline",
            action: {
              type: "action",
              title: "RESPAWN - Game Started!",
              icon: `${APP_URL}/logo.svg`,
              description:
                "Your game is live! Open the app to start capturing territory.",
              label: "Open Game",
              links: {
                actions: [
                  {
                    type: "external-link",
                    label: "Play Now",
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
    console.error("POST /api/actions/challenge error:", error);
    return Response.json(
      { message: "Failed to build accept-challenge transaction" },
      { status: 500, headers }
    );
  }
};
