import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { accounts, activities, users } from "@/db/schema";
import { getValidAccessToken, getActivity, isTrackedRunType, toActivityRow } from "@/lib/strava";

// Strava's one-time subscription validation handshake — echo hub.challenge
// back within 2 seconds. See Wayfinder ticket #2's research.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.STRAVA_WEBHOOK_VERIFY_TOKEN && challenge) {
    return NextResponse.json({ "hub.challenge": challenge });
  }
  return NextResponse.json({ error: "invalid verify token" }, { status: 403 });
}

type StravaWebhookEvent = {
  object_type: "activity" | "athlete";
  object_id: number;
  aspect_type: "create" | "update" | "delete";
  owner_id: number;
  updates?: Record<string, string>;
};

export async function POST(request: NextRequest) {
  try {
    const event: StravaWebhookEvent = await request.json();

    const [account] = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.provider, "strava"), eq(accounts.providerAccountId, String(event.owner_id))));

    if (!account) {
      // No user linked to this athlete (e.g. already deauthorized) — nothing to do.
      return NextResponse.json({ ok: true });
    }

    if (event.object_type === "athlete" && event.updates?.authorized === "false") {
      // Deauthorization — remove everything held for this athlete, per Strava's
      // data retention rules. Deleting the user cascades to their tokens,
      // sessions and runs.
      await db.delete(users).where(eq(users.id, account.userId));
      return NextResponse.json({ ok: true });
    }

    if (event.object_type !== "activity") {
      return NextResponse.json({ ok: true });
    }

    if (event.aspect_type === "delete") {
      await db
        .delete(activities)
        .where(
          and(eq(activities.userId, account.userId), eq(activities.stravaActivityId, BigInt(event.object_id)))
        );
      return NextResponse.json({ ok: true });
    }

    const accessToken = await getValidAccessToken(account.userId);
    const activity = await getActivity(accessToken, event.object_id);

    if (!isTrackedRunType(activity)) {
      return NextResponse.json({ ok: true });
    }

    const row = toActivityRow(activity, account.userId);
    await db
      .insert(activities)
      .values(row)
      .onConflictDoUpdate({
        target: [activities.userId, activities.stravaActivityId],
        set: row,
      });

    return NextResponse.json({ ok: true });
  } catch (error) {
    // Non-2xx tells Strava to retry the event later, per their webhook delivery semantics.
    console.error("Strava webhook processing failed:", error);
    return NextResponse.json({ error: "processing failed" }, { status: 502 });
  }
}
