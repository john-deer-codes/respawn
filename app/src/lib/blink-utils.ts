import { APP_URL } from "@/lib/constants";
import type { GameResult } from "@/lib/types";
import { buildShareText } from "@/lib/game-logic";

// ---------------------------------------------------------------------------
// Blink URL Builders
// ---------------------------------------------------------------------------

/**
 * Build the Solana Action URL for a challenge blink (join game).
 * The Actions API route lives at /api/actions/join/[gameId].
 */
export function buildChallengeBlinkUrl(gameId: string): string {
  return `${APP_URL}/api/actions/join/${gameId}`;
}

/**
 * Build the Solana Action URL for a prediction blink.
 * The Actions API route lives at /api/actions/predict/[gameId].
 */
export function buildPredictBlinkUrl(gameId: string): string {
  return `${APP_URL}/api/actions/predict/${gameId}`;
}

/**
 * Build the Solana Action URL for a results blink.
 * The Actions API route lives at /api/actions/result/[gameId].
 */
export function buildResultBlinkUrl(gameId: string): string {
  return `${APP_URL}/api/actions/result/${gameId}`;
}

// ---------------------------------------------------------------------------
// dial.to Interstitial
// ---------------------------------------------------------------------------

/**
 * Wrap a Solana Action URL in a dial.to interstitial link so it can be
 * shared on social media and opened by any Blink-compatible client.
 *
 * Format: https://dial.to/?action=<encoded-action-url>
 */
export function buildDialToUrl(actionUrl: string): string {
  const encoded = encodeURIComponent(actionUrl);
  return `https://dial.to/?action=${encoded}`;
}

// ---------------------------------------------------------------------------
// Share Helpers
// ---------------------------------------------------------------------------

/**
 * Build the shareable dial.to link for a challenge blink.
 */
export function buildChallengeShareUrl(gameId: string): string {
  return buildDialToUrl(buildChallengeBlinkUrl(gameId));
}

/**
 * Build the shareable dial.to link for a prediction blink.
 */
export function buildPredictShareUrl(gameId: string): string {
  return buildDialToUrl(buildPredictBlinkUrl(gameId));
}

/**
 * Build the full share text for a game result, including the Wordle-style
 * emoji grid and a dial.to link for the results blink.
 */
export function buildResultShareText(result: GameResult): string {
  const shareText = buildShareText(result);
  const resultUrl = buildDialToUrl(buildResultBlinkUrl(result.gameId));
  return `${shareText}\n${resultUrl}`;
}

/**
 * Build a Twitter/X share URL with pre-filled text.
 */
export function buildTwitterShareUrl(text: string): string {
  const encoded = encodeURIComponent(text);
  return `https://twitter.com/intent/tweet?text=${encoded}`;
}

/**
 * Build the direct game URL for a given game ID.
 */
export function buildGameUrl(gameId: string): string {
  return `${APP_URL}/game/${gameId}`;
}

/**
 * Build the results page URL for a given game ID.
 */
export function buildResultPageUrl(gameId: string): string {
  return `${APP_URL}/results/${gameId}`;
}
