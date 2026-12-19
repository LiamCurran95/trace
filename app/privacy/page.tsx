import type { Metadata } from "next";
import Link from "next/link";
import { FONT, NASA_RED } from "@/lib/palette";

export const metadata: Metadata = {
  title: "Privacy · Trace",
  description: "What Trace stores about you, where it is kept and how to delete it.",
};

const label: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" };
const heading: React.CSSProperties = { ...label, borderTop: "1px solid #000", paddingTop: 8, marginTop: 40, marginBottom: 12 };
const list: React.CSSProperties = { paddingLeft: 20, display: "grid", gap: 6 };
const link: React.CSSProperties = { textDecoration: "underline" };

export default function Privacy() {
  return (
    <main style={{ minHeight: "100vh", background: "#ffffff", color: "#000000", fontFamily: FONT }}>
      <div style={{ height: 10, background: NASA_RED }} />
      <div style={{ maxWidth: 680, padding: "32px clamp(20px, 5vw, 64px) 64px", fontSize: 16, lineHeight: 1.5 }}>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #000", paddingTop: 8, ...label }}>
          <Link href="/">Trace</Link>
          <span>Last updated 19 December 2026</span>
        </div>

        <h1 style={{ fontSize: "clamp(48px, 9vw, 96px)", fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 0.9, marginTop: 48 }}>
          Privacy
        </h1>
        <p style={{ marginTop: 20, fontSize: 18 }}>
          Trace draws your Strava runs on a map. It stores only what it needs to do that, shows it only to you, and deletes it when you
          disconnect.
        </p>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>1</span> What Trace stores
        </h2>
        <p>When you connect with Strava, Trace saves:</p>
        <ul style={{ ...list, marginTop: 8 }}>
          <li>Your Strava athlete ID, name and profile picture address.</li>
          <li>The access tokens Strava issues, so Trace can read your activities.</li>
          <li>Your runs and trail runs: name, start time, distance, moving time and the route line.</li>
        </ul>
        <p style={{ marginTop: 12 }}>
          Trace asks Strava for permission to read all your activities, including private ones, so your map is complete. It keeps only
          runs and trail runs. It never writes to your Strava account and does not store your email address.
        </p>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>2</span> Who can see it
        </h2>
        <p>
          Only you. Your runs are shown to you when you are signed in and to nobody else. Trace has no public profiles, feeds or
          sharing. Your data is not sold, not used for advertising and not used to train AI models.
        </p>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>3</span> Where it is kept
        </h2>
        <ul style={list}>
          <li>The site runs on Vercel, and your data is held in a PostgreSQL database.</li>
          <li>Map tiles come from Mapbox, so your browser contacts Mapbox to load the map. Your routes are drawn in your browser.</li>
          <li>Trace sets one cookie, which keeps you signed in. It uses no analytics or advertising cookies.</li>
        </ul>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>4</span> Deleting your data
        </h2>
        <p>
          Revoke Trace&apos;s access in your{" "}
          <a href="https://www.strava.com/settings/apps" style={link}>
            Strava app settings
          </a>
          . Strava then notifies Trace, and Trace deletes your account, tokens and every stored run. If you delete or edit a single
          activity on Strava, Trace removes or updates its copy too.
        </p>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>5</span> Demo mode
        </h2>
        <p>
          The{" "}
          <Link href="/?demo" style={link}>
            demo
          </Link>{" "}
          uses made-up runs bundled with the site. It needs no sign-in and stores nothing about you.
        </p>

        <h2 style={heading}>
          <span style={{ color: NASA_RED }}>6</span> Contact
        </h2>
        <p>
          For questions, or to ask for your data to be deleted by hand,{" "}
          <a href="https://github.com/LiamCurran95/trace/issues" style={link}>
            open an issue on GitHub
          </a>
          . Issues are public, so leave out anything private; your Strava name is enough to find your account.
        </p>

        <p style={{ ...label, marginTop: 48, borderTop: "1px solid #000", paddingTop: 8 }}>
          Trace is an independent project and is not affiliated with or endorsed by Strava.
        </p>
      </div>
    </main>
  );
}
