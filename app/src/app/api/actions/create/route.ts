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
  AddEntity,
  InitializeComponent,
  ApplySystem,
} from "@magicblock-labs/bolt-sdk";
import {
  APP_URL,
  RPC_ENDPOINT,
  MIN_WAGER_SOL,
  MAX_WAGER_SOL,
  WORLD_INSTANCE_ID,
  GRID_STATE_COMPONENT_ID,
  PLAYER_STATE_COMPONENT_ID,
  GAME_CONFIG_COMPONENT_ID,
  INIT_GAME_SYSTEM_ID,
} from "@/lib/constants";
import { buildCreateEscrowIx, buildCreatePoolIx } from "@/lib/anchor-instructions";

const headers = createActionHeaders();

export const GET = async () => {
  try {
    const payload: ActionGetResponse = {
      type: "action",
      title: "RESPAWN - Create Game",
      icon: `${APP_URL}/logo.svg`,
      description:
        "Create a new RESPAWN territory-capture game and stake SOL. " +
        "An 8x8 grid battlefield awaits -- capture more territory than your " +
        "opponent before time runs out. Your wager is locked in escrow until " +
        "the game resolves.",
      label: "Create Game",
      links: {
        actions: [
          {
            type: "transaction",
            label: "Create Game",
            href: `/api/actions/create?wager={wager}`,
            parameters: [
              {
                name: "wager",
                label: "Wager amount (SOL)",
                type: "number",
                required: true,
                min: MIN_WAGER_SOL,
                max: MAX_WAGER_SOL,
              },
            ],
          },
        ],
      },
    };

    return Response.json(payload, { headers });
  } catch (error) {
    console.error("GET /api/actions/create error:", error);
    return Response.json(
      { message: "Failed to build create-game action" },
      { status: 500, headers }
    );
  }
};

export const OPTIONS = async () => Response.json(null, { headers });

export const POST = async (request: Request) => {
  try {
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
    const wagerParam = url.searchParams.get("wager");
    const wagerSol = wagerParam ? parseFloat(wagerParam) : MIN_WAGER_SOL;

    if (isNaN(wagerSol) || wagerSol < MIN_WAGER_SOL || wagerSol > MAX_WAGER_SOL) {
      return Response.json(
        { message: `Wager must be between ${MIN_WAGER_SOL} and ${MAX_WAGER_SOL} SOL` },
        { status: 400, headers }
      );
    }

    const wagerLamports = Math.round(wagerSol * LAMPORTS_PER_SOL);
    const connection = new Connection(RPC_ENDPOINT, "confirmed");
    const worldPda = FindWorldPda({ worldId: new BN(parseInt(WORLD_INSTANCE_ID, 10)) });

    // 1. Add a new BOLT entity
    const addEntityResult = await AddEntity({
      payer: account,
      world: worldPda,
      connection,
    });
    const entityPda = addEntityResult.entityPda;

    // 2. Initialize component accounts
    const initGrid = await InitializeComponent({
      payer: account,
      entity: entityPda,
      componentId: GRID_STATE_COMPONENT_ID,
    });
    const initPlayers = await InitializeComponent({
      payer: account,
      entity: entityPda,
      componentId: PLAYER_STATE_COMPONENT_ID,
    });
    const initConfig = await InitializeComponent({
      payer: account,
      entity: entityPda,
      componentId: GAME_CONFIG_COMPONENT_ID,
    });

    // 3. Call init_game system
    const initGameIx = await ApplySystem({
      authority: account,
      systemId: INIT_GAME_SYSTEM_ID,
      world: worldPda,
      entities: [
        {
          entity: entityPda,
          components: [
            { componentId: GRID_STATE_COMPONENT_ID },
            { componentId: PLAYER_STATE_COMPONENT_ID },
            { componentId: GAME_CONFIG_COMPONENT_ID },
          ],
        },
      ],
      args: {
        wager_lamports: new BN(wagerLamports),
        time_limit: new BN(120),
      },
    });

    // 4. Create escrow (Anchor prediction program)
    const escrowIx = await buildCreateEscrowIx(account, entityPda, wagerLamports);

    // 5. Create prediction pool so spectators can bet immediately
    const poolIx = await buildCreatePoolIx(account, entityPda);

    // 6. Assemble transaction
    const transaction = new Transaction()
      .add(addEntityResult.instruction)
      .add(initGrid.instruction)
      .add(initPlayers.instruction)
      .add(initConfig.instruction)
      .add(initGameIx.instruction)
      .add(escrowIx)
      .add(poolIx);

    transaction.feePayer = account;
    transaction.recentBlockhash = (
      await connection.getLatestBlockhash()
    ).blockhash;

    const payload: ActionPostResponse = await createPostResponse({
      fields: {
        type: "transaction",
        transaction,
        message: `Creating RESPAWN game with ${wagerSol} SOL wager. Good luck, commander!`,
        links: {
          next: {
            type: "inline",
            action: {
              type: "action",
              title: "RESPAWN - Game Created!",
              icon: `${APP_URL}/logo.svg`,
              description: "Your game is live! Share the challenge link to find an opponent.",
              label: "Game Created",
              links: {
                actions: [
                  {
                    type: "external-link",
                    label: "Open Game",
                    href: `${APP_URL}/game/${entityPda.toBase58()}`,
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
    console.error("POST /api/actions/create error:", error);
    return Response.json(
      { message: "Failed to build create-game transaction" },
      { status: 500, headers }
    );
  }
};
