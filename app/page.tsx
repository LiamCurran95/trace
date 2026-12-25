import Image from "next/image";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { activities } from "@/db/schema";
import type { Run } from "@/lib/types";
import { signInStravaAction } from "@/app/actions";
import RunsMap from "@/components/RunsMap";
import RouteTrace, { type TraceSlide } from "@/components/RouteTrace";
import { DEMO_USER_NAME, demoRuns } from "@/lib/demo";
import demoRoutes from "@/lib/demo-routes.json";
import { outlinePath, overlaidPaths } from "@/lib/outline";
import { FONT, NASA_RED } from "@/lib/palette";

const label: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" };

const button: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 48,
  padding: "0 22px",
  border: "1px solid #000",
  borderRadius: 0,
  cursor: "pointer",
  fontFamily: FONT,
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
};

type BaseRoute = { name: string; distanceKm: number; points: [number, number][] };

const routes = demoRoutes as BaseRoute[];

// Which sample routes make up each simulated month on the landing page.
const MONTHS = [
  [0, 4, 1, 9, 2, 5, 6, 10],
  [3, 9, 8, 4, 6, 1, 5],
  [2, 10, 5, 0, 9, 8],
  [1, 6, 4, 3, 10, 2, 9, 0, 5],
];

// The landing page drawing: it alternates between a single run and a month of overlaid runs.
const buildSlides = (): TraceSlide[] => {
  const singles = routes.map((route) => ({
    title: route.name,
    tracks: [{ d: outlinePath(route.points), distanceKm: route.distanceKm }],
  }));

  const now = new Date();
  const months = MONTHS.map((picks, i) => {
    const picked = picks.map((pick) => routes[pick]);
    const paths = overlaidPaths(picked.map((route) => route.points));
    return {
      // This month first, then back through the ones before it.
      title: new Date(now.getFullYear(), now.getMonth() - i, 1).toLocaleString("en", { month: "long" }),
      tracks: picked.map((route, j) => ({ d: paths[j], distanceKm: route.distanceKm })),
    };
  });

  return singles.flatMap((single, i) => [single, months[i % months.length]]);
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // ?demo shows bundled sample runs: no sign-in, no database, no Strava calls.
  if ("demo" in (await searchParams)) {
    return <RunsMap runs={demoRuns} userName={DEMO_USER_NAME} demo />;
  }

  const session = await auth();

  if (!session?.user) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#ffffff", color: "#000000", fontFamily: FONT }}>
        <div style={{ height: 10, background: NASA_RED }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "32px clamp(20px, 5vw, 64px)" }}>
          <div style={{ borderTop: "1px solid #000", paddingTop: 8, ...label }}>Run mapping system</div>

          <div className="landing-body">
            <div>
              <h1 style={{ fontSize: "clamp(96px, 20vw, 300px)", fontWeight: 700, letterSpacing: "-0.05em", lineHeight: 0.8 }}>Trace</h1>
              <p style={{ marginTop: 24, maxWidth: 460, fontSize: 18, lineHeight: 1.45 }}>
                Every run you&apos;ve logged, drawn on one map and replayed in order.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 28 }}>
                <form action={signInStravaAction}>
                  <button type="submit" style={{ display: "block", padding: 0, border: "none", background: "none", cursor: "pointer" }}>
                    <Image src="/btn_strava_connect_with_orange.svg" alt="Connect with Strava" width={237} height={48} unoptimized priority />
                  </button>
                </form>
                <Link href="/?demo" style={{ ...button, background: "#fff", color: "#000" }}>
                  Try the demo
                </Link>
              </div>
            </div>
            <div className="landing-trace">
              <RouteTrace slides={buildSlides()} />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", gap: 16, borderTop: "1px solid #000", paddingTop: 8, ...label }}>
            <span>
              <span style={{ color: NASA_RED }}>1</span> Sign in · <span style={{ color: NASA_RED }}>2</span> Import ·{" "}
              <span style={{ color: NASA_RED }}>3</span> Replay
            </span>
            <Link href="/privacy">Privacy</Link>
          </div>
        </div>
      </main>
    );
  }

  const rows = await db
    .select()
    .from(activities)
    .where(eq(activities.userId, session.user.id))
    .orderBy(activities.startedAt);

  const runs: Run[] = rows.map((row) => ({
    id: row.id,
    date: row.startedAt.toISOString().slice(0, 10),
    name: row.name,
    distanceKm: Number(row.distanceMeters) / 1000,
    points: row.points,
    stravaUrl: `https://www.strava.com/activities/${row.stravaActivityId}`,
  }));

  return <RunsMap runs={runs} userName={session.user.name} />;
}
