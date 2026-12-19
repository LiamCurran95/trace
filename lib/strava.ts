import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, type activities } from "@/db/schema";

const RUN_TYPES = new Set(["Run", "TrailRun"]);

type StravaTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix seconds
};

type StravaActivitySummary = {
  id: number;
  name: string;
  type: string; // legacy field
  sport_type: string; // e.g. "Run" | "TrailRun"
  start_date: string; // ISO
  distance: number; // meters
  moving_time: number; // seconds
  map: { summary_polyline: string | null };
};

type ActivityRow = typeof activities.$inferInsert;

// Strava caps requests per 15 minutes and per day across the whole app, not
// per user, and answers 429 once the cap is hit.
export class StravaRateLimitError extends Error {
  constructor() {
    super("Strava rate limit reached");
    this.name = "StravaRateLimitError";
  }
}

const failed = async (what: string, res: Response) =>
  res.status === 429 ? new StravaRateLimitError() : new Error(`Strava ${what} failed: ${res.status} ${await res.text()}`);

// Google's polyline algorithm, decode side (Strava's summary_polyline uses it).
export function decodePolyline(encoded: string, precision = 5): [number, number][] {
  const factor = Math.pow(10, precision);
  const points: [number, number][] = [];
  let index = 0,
    lat = 0,
    lng = 0;

  while (index < encoded.length) {
    let result = 0,
      shift = 0,
      b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lng / factor, lat / factor]);
  }
  return points;
}

// Returns a valid Strava access token for the user, refreshing it first if
// it's expired (lazy/on-demand refresh, per Wayfinder ticket #3's decision —
// no background cron job). Persists the refreshed tokens back to the account
// row, since Strava rotates the refresh token on every use.
export async function getValidAccessToken(userId: string): Promise<string> {
  const [account] = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.provider, "strava")));

  if (!account?.access_token || !account.refresh_token) {
    throw new Error(`No Strava account linked for user ${userId}`);
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (account.expires_at && account.expires_at > nowSeconds + 60) {
    return account.access_token;
  }

  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: account.refresh_token,
    }),
  });
  if (!res.ok) {
    throw await failed("token refresh", res);
  }
  const refreshed: StravaTokenResponse = await res.json();

  await db
    .update(accounts)
    .set({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token,
      expires_at: refreshed.expires_at,
    })
    .where(and(eq(accounts.userId, userId), eq(accounts.provider, "strava")));

  return refreshed.access_token;
}

export async function listAthleteActivities(
  accessToken: string,
  { page = 1, perPage = 30 }: { page?: number; perPage?: number } = {}
): Promise<StravaActivitySummary[]> {
  const url = new URL("https://www.strava.com/api/v3/athlete/activities");
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));

  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) {
    throw await failed("list activities", res);
  }
  return res.json();
}

export async function getActivity(
  accessToken: string,
  stravaActivityId: number | bigint
): Promise<StravaActivitySummary> {
  const res = await fetch(`https://www.strava.com/api/v3/activities/${stravaActivityId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw await failed("get activity", res);
  }
  return res.json();
}

export function isTrackedRunType(activity: Pick<StravaActivitySummary, "sport_type" | "type">) {
  return RUN_TYPES.has(activity.sport_type) || RUN_TYPES.has(activity.type);
}

// Maps a raw Strava activity into the shape `activities` expects, decoding
// summary_polyline into points per ticket #8's decision.
export function toActivityRow(activity: StravaActivitySummary, userId: string): ActivityRow {
  return {
    userId,
    stravaActivityId: BigInt(activity.id),
    type: activity.sport_type || activity.type,
    name: activity.name,
    startedAt: new Date(activity.start_date),
    distanceMeters: activity.distance.toString(),
    movingTimeSeconds: activity.moving_time,
    points: activity.map.summary_polyline ? decodePolyline(activity.map.summary_polyline) : [],
    source: "summary",
  };
}
