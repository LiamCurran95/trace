"use client";

// Distance per calendar month as twelve columns. With all years shown, each
// column adds that month up across the years. Clicking a column filters the map.

import { useState } from "react";
import type { Run } from "@/lib/types";
import { FONT, type Palette } from "@/lib/palette";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HEIGHT = 72;

const km = (value: number) => `${Math.round(value).toLocaleString("en-GB")} km`;

export function MonthChart({
  runs,
  month,
  onSelect,
  p,
}: {
  runs: Run[]; // the chosen year's runs, not filtered by month
  month: number | null; // 0-11
  onSelect: (month: number | null) => void;
  p: Palette;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  const totals = MONTHS.map(() => ({ km: 0, runs: 0 }));
  for (const run of runs) {
    const total = totals[Number(run.date.slice(5, 7)) - 1];
    total.km += run.distanceKm;
    total.runs += 1;
  }
  const max = Math.max(...totals.map((t) => t.km));
  if (max === 0) return null;

  const peak = totals.findIndex((t) => t.km === max);
  const shown = hovered ?? month ?? peak;
  const describe = (i: number) => `${km(totals[i].km)}, ${totals[i].runs} run${totals[i].runs === 1 ? "" : "s"}`;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 10, fontVariantNumeric: "tabular-nums" }}>
        <span style={{ fontWeight: 700 }}>
          {MONTHS[shown]}
          {hovered === null && month === null && <span style={{ color: p.muted, fontWeight: 400 }}> · most</span>}
        </span>
        <span>{describe(shown)}</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)" }} onMouseLeave={() => setHovered(null)}>
        {totals.map((total, i) => {
          const active = month === null || month === i;
          return (
            <button
              key={MONTHS[i]}
              onClick={() => onSelect(month === i ? null : i)}
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              disabled={total.runs === 0}
              aria-pressed={month === i}
              aria-label={`${MONTHS[i]}: ${describe(i)}`}
              style={{
                border: "none",
                background: "transparent",
                padding: 0,
                cursor: total.runs === 0 ? "default" : "pointer",
                fontFamily: FONT,
                fontSize: 10,
                fontWeight: month === i ? 700 : 400,
                color: month === i || hovered === i ? p.ink : p.muted,
              }}
            >
              <span style={{ display: "flex", alignItems: "flex-end", height: HEIGHT, padding: "0 1px", borderBottom: `1px solid ${p.ink}` }}>
                <span
                  style={{
                    width: "100%",
                    height: total.km === 0 ? 0 : Math.max(2, (total.km / max) * HEIGHT),
                    background: active || hovered === i ? p.red : p.faint,
                  }}
                />
              </span>
              <span style={{ display: "block", paddingTop: 5 }}>{MONTHS[i][0]}</span>
            </button>
          );
        })}
      </div>

      {month !== null && (
        <button
          onClick={() => onSelect(null)}
          style={{ marginTop: 10, border: "none", background: "transparent", padding: 0, color: p.ink, cursor: "pointer", fontFamily: FONT, fontSize: 12, textDecoration: "underline" }}
        >
          Show all months
        </button>
      )}
    </div>
  );
}
