"use client";

// The spec card for a run picked on the map. Popular streets have many runs on
// top of each other, so it steps through every run under the click.

import { useEffect } from "react";
import type { Run } from "@/lib/types";
import { FONT, type Palette } from "@/lib/palette";

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function RunCard({
  run,
  position,
  count,
  onStep,
  onPlay,
  onClose,
  p,
}: {
  run: Run;
  position: number; // 1-based
  count: number;
  onStep: (by: 1 | -1) => void;
  onPlay: () => void;
  onClose: () => void;
  p: Palette;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const button: React.CSSProperties = {
    border: `1px solid ${p.ink}`,
    borderRadius: 0,
    background: p.bg,
    color: p.ink,
    cursor: "pointer",
    fontFamily: FONT,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    minHeight: 36,
    padding: "0 12px",
  };

  return (
    <section
      className="run-card"
      aria-label="Selected run"
      style={{ background: p.bg, color: p.ink, borderStyle: "solid", borderWidth: "6px 1px 1px", borderColor: `${p.red} ${p.ink} ${p.ink}`, fontFamily: FONT }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" }}>
        <span style={{ color: p.muted, fontVariantNumeric: "tabular-nums" }}>
          {count === 1 ? "1 run here" : `Run ${position} of ${count} here`}
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{ border: "none", background: "none", color: p.ink, cursor: "pointer", fontSize: 18, lineHeight: 1, width: 32, height: 32, marginRight: -10 }}
        >
          ×
        </button>
      </div>

      <div aria-live="polite">
        <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em", lineHeight: 1.2, overflowWrap: "anywhere" }}>{run.name}</h2>
        <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, marginTop: 12, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
          <dt style={{ color: p.muted }}>Date</dt>
          <dd>{formatDate(run.date)}</dd>
          <dt style={{ color: p.muted }}>Distance</dt>
          <dd>{run.distanceKm.toFixed(2)} km</dd>
        </dl>
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        {count > 1 && (
          <>
            <button onClick={() => onStep(-1)} aria-label="Newer run here" style={button}>
              ←
            </button>
            <button onClick={() => onStep(1)} aria-label="Older run here" style={button}>
              →
            </button>
          </>
        )}
        <button onClick={onPlay} style={{ ...button, flex: 1 }}>
          Play from here
        </button>
      </div>

      {run.stravaUrl && (
        <a
          href={run.stravaUrl}
          target="_blank"
          rel="noreferrer"
          style={{ display: "inline-block", marginTop: 12, fontSize: 12, fontWeight: 700, textDecoration: "underline" }}
        >
          View on Strava
        </a>
      )}
    </section>
  );
}
