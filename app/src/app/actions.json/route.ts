import { ACTIONS_CORS_HEADERS, APP_URL } from "@/lib/constants";
import { NextResponse } from "next/server";

/**
 * actions.json - Solana Actions / Blinks routing manifest.
 *
 * This tells wallets and Blinks-aware clients how to map public-facing URLs
 * to the underlying Actions API endpoints.
 */

export const GET = async () => {
  const payload = {
    rules: [
      // /game/* renders the challenge action (accept an existing game)
      {
        pathPattern: "/game/*",
        apiPath: "/api/actions/challenge/*",
      },
      // /predict/* renders the prediction action
      {
        pathPattern: "/predict/*",
        apiPath: "/api/actions/predict/*",
      },
      // Fallback: any /api/actions/** path is an action itself
      {
        pathPattern: "/api/actions/**",
        apiPath: "/api/actions/**",
      },
    ],
  };

  return NextResponse.json(payload, { headers: ACTIONS_CORS_HEADERS });
};

// CORS pre-flight
export const OPTIONS = GET;
