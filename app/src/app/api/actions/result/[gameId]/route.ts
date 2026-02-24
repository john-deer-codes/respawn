import {
  createActionHeaders,
} from "@solana/actions";
import { PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { APP_URL } from "@/lib/constants";
import { fetchEscrow, fetchPool } from "@/lib/anchor-instructions";

const headers = createActionHeaders();

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) => {
  try {
    const { gameId } = await params;

    // Fetch real data from on-chain accounts
    let winner = "Unknown";
    let totalWager = "0";
    let totalPredictionPool = "0";

    try {
      const gameEntity = new PublicKey(gameId);

      const escrow = await fetchEscrow(gameEntity);
      if (escrow) {
        totalWager = ((Number(escrow.wagerLamports) * 2) / LAMPORTS_PER_SOL).toFixed(2);
        if (escrow.winner === 1) winner = "Player 1";
        else if (escrow.winner === 2) winner = "Player 2";
        else if (escrow.winner === 3) winner = "Draw";
      }

      const pool = await fetchPool(gameEntity);
      if (pool) {
        const totalStaked = Number(pool.totalStakedPlayer1) + Number(pool.totalStakedPlayer2);
        totalPredictionPool = (totalStaked / LAMPORTS_PER_SOL).toFixed(2);
      }
    } catch {
      // Fall back to placeholder
    }

    const payload = {
      type: "completed" as const,
      title: `RESPAWN - ${winner} Wins!`,
      icon: `${APP_URL}/logo.svg`,
      description:
        `Game Over! ${winner} has claimed victory.\n\n` +
        `Wager Pool: ${totalWager} SOL (awarded to winner)\n` +
        `Prediction Pool: ${totalPredictionPool} SOL (distributed to correct predictors)\n\n` +
        `Game ID: ${gameId.slice(0, 8)}...`,
      label: "Game Complete",
      links: {
        actions: [
          {
            type: "external-link" as const,
            label: "View Full Results",
            href: `${APP_URL}/results/${gameId}`,
          },
        ],
      },
    };

    return Response.json(payload, { headers });
  } catch (error) {
    console.error("GET /api/actions/result error:", error);
    return Response.json(
      { message: "Failed to fetch game results" },
      { status: 500, headers }
    );
  }
};

export const OPTIONS = async () => Response.json(null, { headers });
