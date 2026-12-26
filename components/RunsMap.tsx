"use client";

// Sidebar-cockpit layout: a fixed sidebar holds the view mode, playback
// transport and year filter, and the map fills the rest. On narrow screens the
// sidebar slides over the map and collapses behind a tab. Styled after the
// 1970s NASA graphics standards manual: a red band, numbered sections, black
// rules, square controls and a spec table.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapCanvas } from "@/components/MapCanvas";
import { MonthChart } from "@/components/MonthChart";
import { RunCard } from "@/components/RunCard";
import { usePlayback } from "@/hooks/usePlayback";
import type { Run, ViewMode } from "@/lib/types";
import { buildHeat, type HeatLevel } from "@/lib/heat";
import { FONT, palettes, type Palette, type Theme } from "@/lib/palette";
import { signOutAction } from "@/app/actions";

export default function RunsMap({
  runs: allRuns,
  userName,
  demo = false,
}: {
  runs: Run[];
  userName?: string | null;
  demo?: boolean;
}) {
  const router = useRouter();
  const [year, setYear] = useState<string>("all");
  const [month, setMonth] = useState<number | null>(null); // 0-11
  const [mode, setMode] = useState<ViewMode>("static");
  const [navOpen, setNavOpen] = useState(false); // narrow screens only
  const [theme, setTheme] = useState<Theme>("light");
  const [importState, setImportState] = useState<
    { status: "idle" } | { status: "loading" } | { status: "done"; imported: number } | { status: "busy"; imported: number } | { status: "error" }
  >({ status: "idle" });

  async function importHistory() {
    setImportState({ status: "loading" });
    try {
      const res = await fetch("/api/strava/import", { method: "POST" });
      if (res.status === 429) {
        // Strava's request limit was hit part-way; whatever came through is saved.
        const { imported } = await res.json();
        setImportState({ status: "busy", imported });
        router.refresh();
        return;
      }
      if (!res.ok) throw new Error("import failed");
      const { imported } = await res.json();
      setImportState({ status: "done", imported });
      router.refresh(); // re-fetch the server-rendered run list so new imports show up
    } catch {
      setImportState({ status: "error" });
    }
  }

  const runsPerYear = useMemo(() => {
    const counts = new Map<string, number>();
    allRuns.forEach((r) => counts.set(r.date.slice(0, 4), (counts.get(r.date.slice(0, 4)) ?? 0) + 1));
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [allRuns]);
  const yearRuns = useMemo(() => runsInYear(allRuns, year), [allRuns, year]);
  const runs = useMemo(
    () => (month === null ? yearRuns : yearRuns.filter((r) => monthOf(r) === month)),
    [yearRuns, month]
  );

  const totalKm = useMemo(() => runs.reduce((sum, r) => sum + r.distanceKm, 0), [runs]);
  const heat = useMemo(() => (mode === "heat" ? buildHeat(runs) : null), [runs, mode]);
  const playback = usePlayback(runs);
  const p = palettes[theme];

  // The runs under the last click on the map, newest first, and which one is open.
  const [picked, setPicked] = useState<{ runs: Run[]; index: number } | null>(null);
  const pickRuns = useCallback(
    (ids: string[]) => {
      const under = new Set(ids);
      const found = runs.filter((r) => under.has(r.id)).reverse();
      setPicked(found.length > 0 ? { runs: found, index: 0 } : null);
    },
    [runs]
  );
  const closeCard = useCallback(() => setPicked(null), []);
  const pickedRun = picked?.runs[picked.index] ?? null;

  // Changing the year, month or view clears the pick, which may not be on the map
  // any more. The month carries over between years, so they can be compared, unless
  // the new year has no runs in it.
  const changeYear = (y: string) => {
    setYear(y);
    if (month !== null && !runsInYear(allRuns, y).some((r) => monthOf(r) === month)) setMonth(null);
    setPicked(null);
  };
  const changeMonth = (m: number | null) => {
    setMonth(m);
    setPicked(null);
  };
  const changeMode = (m: ViewMode) => {
    setMode(m);
    setPicked(null);
  };

  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", overflow: "hidden", background: p.bg, fontFamily: FONT }}>
      <div className="runs-nav" data-open={navOpen}>
        <div
          id="runs-sidebar"
          className="runs-sidebar"
          style={{
            background: p.bg,
            color: p.ink,
            borderRight: `1px solid ${p.ink}`,
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
          }}
        >
          <div style={{ height: 10, background: p.red, flexShrink: 0 }} />

          <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 28, flex: 1 }}>
            <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <h1 style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 0.9 }}>Trace</h1>
                <button
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  style={{ ...cellStyle(false, p), padding: "5px 8px", fontSize: 10 }}
                  aria-label="Toggle theme"
                >
                  {theme === "dark" ? "Day" : "Night"}
                </button>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 12 }}>
                <span style={{ color: p.muted }}>{userName ?? "Signed in"}</span>
                {demo ? (
                  <Link href="/" style={{ color: p.ink, fontSize: 12, textDecoration: "underline" }}>
                    Use your own runs
                  </Link>
                ) : (
                  <form action={signOutAction}>
                    <button
                      type="submit"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: p.ink,
                        cursor: "pointer",
                        textDecoration: "underline",
                        fontSize: 12,
                        padding: 0,
                        fontFamily: FONT,
                      }}
                    >
                      Sign out
                    </button>
                  </form>
                )}
              </div>
            </header>

            {demo && (
              <div style={{ background: p.panel, padding: "10px 12px", fontSize: 12, lineHeight: 1.5 }}>
                <span style={{ ...labelStyle(p), color: p.red, display: "block", marginBottom: 4 }}>Note</span>
                Demo mode: made-up runs around Berlin. Try playback and the year filter.
              </div>
            )}

            <section>
              <SectionHead number="1" title="View" p={p} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", border: `1px solid ${p.ink}` }}>
                {(["static", "heat", "playback"] as const).map((m, i) => (
                  <button
                    key={m}
                    onClick={() => changeMode(m)}
                    aria-pressed={mode === m}
                    style={{
                      ...cellStyle(mode === m, p),
                      border: "none",
                      borderLeft: i > 0 ? `1px solid ${p.ink}` : "none",
                      padding: "10px 0",
                    }}
                  >
                    {VIEW_LABELS[m]}
                  </button>
                ))}
              </div>

              {heat && heat.levels.length > 0 && <HeatKey levels={heat.levels} p={p} />}

              {mode === "playback" && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ display: "flex", alignItems: "stretch", gap: 8, marginBottom: 10 }}>
                    <button
                      onClick={playback.toggle}
                      aria-label={playback.playing ? "Pause" : "Play"}
                      style={{
                        border: "none",
                        width: 40,
                        height: 36,
                        background: p.red,
                        color: "#ffffff",
                        cursor: "pointer",
                        fontSize: 14,
                      }}
                    >
                      {playback.playing ? "❚❚" : "▶"}
                    </button>
                    <select
                      value={playback.speed}
                      onChange={(e) => playback.setSpeed(Number(e.target.value))}
                      style={{
                        flex: 1,
                        background: p.bg,
                        color: p.ink,
                        border: `1px solid ${p.ink}`,
                        borderRadius: 0,
                        padding: "0 8px",
                        fontFamily: FONT,
                        fontSize: 12,
                      }}
                    >
                      {[0.5, 1, 2, 4, 8].map((s) => (
                        <option key={s} value={s}>
                          Speed {s}×
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.001}
                    value={playback.progress}
                    onChange={(e) => playback.scrubTo(Number(e.target.value))}
                    style={{ width: "100%", accentColor: p.red }}
                    aria-label="Playback position"
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: p.muted, fontVariantNumeric: "tabular-nums" }}>
                    <span>{runs[playback.runIndex]?.date ?? "—"}</span>
                    <span>{Math.round(playback.progress * 100)}%</span>
                  </div>
                </div>
              )}
            </section>

            <section>
              <SectionHead number="2" title="Year" p={p} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <button onClick={() => changeYear("all")} style={rowStyle(year === "all", p)}>
                  <span>All years</span>
                  <span>{allRuns.length}</span>
                </button>
                {runsPerYear.map(([y, count]) => (
                  <button key={y} onClick={() => changeYear(y)} style={rowStyle(year === y, p)}>
                    <span>{y}</span>
                    <span>{count}</span>
                  </button>
                ))}
              </div>
            </section>

            <section style={{ flex: 1 }}>
              <SectionHead number="3" title="Month" p={p} />
              <MonthChart runs={yearRuns} month={month} onSelect={changeMonth} p={p} />
            </section>

            <section>
              <SectionHead number="4" title="Data" p={p} />
              <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", fontSize: 12, rowGap: 6, fontVariantNumeric: "tabular-nums" }}>
                <dt style={{ color: p.muted }}>Runs shown</dt>
                <dd>{runs.length}</dd>
                <dt style={{ color: p.muted }}>Distance</dt>
                <dd>{Math.round(totalKm).toLocaleString("en-GB")} km</dd>
                <dt style={{ color: p.muted }}>Source</dt>
                <dd>{demo ? "Sample data" : "Strava"}</dd>
              </dl>

              {!demo && (
                <div style={{ marginTop: 14 }}>
                  <button
                    onClick={importHistory}
                    disabled={importState.status === "loading"}
                    style={{
                      ...cellStyle(false, p),
                      width: "100%",
                      padding: "10px 12px",
                      cursor: importState.status === "loading" ? "default" : "pointer",
                      opacity: importState.status === "loading" ? 0.6 : 1,
                    }}
                  >
                    {importState.status === "loading" ? "Importing…" : "Import my history"}
                  </button>
                  {importState.status === "done" && (
                    <div style={{ fontSize: 11, color: p.muted, marginTop: 6 }}>
                      Imported {importState.imported} run{importState.imported === 1 ? "" : "s"}.
                    </div>
                  )}
                  {importState.status === "busy" && (
                    <div style={{ fontSize: 11, color: p.red, marginTop: 6 }}>
                      Strava is limiting requests right now.{" "}
                      {importState.imported > 0 && `Imported ${importState.imported} run${importState.imported === 1 ? "" : "s"} so far. `}
                      Try again in 15 minutes to get the rest.
                    </div>
                  )}
                  {importState.status === "error" && (
                    <div style={{ fontSize: 11, color: p.red, marginTop: 6 }}>Import failed. Try again.</div>
                  )}
                </div>
              )}
            </section>

            <div style={{ ...labelStyle(p), fontSize: 9 }}>Powered by Strava</div>
          </div>
        </div>
        <button
          className="runs-nav-tab"
          onClick={() => setNavOpen(!navOpen)}
          aria-expanded={navOpen}
          aria-controls="runs-sidebar"
          aria-label={navOpen ? "Collapse menu" : "Expand menu"}
          style={{ background: p.bg, color: p.ink, border: `1px solid ${p.ink}`, borderLeft: "none" }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d={navOpen ? "M10.5 2.5 5 8l5.5 5.5" : "M5.5 2.5 11 8l-5.5 5.5"} />
          </svg>
        </button>
      </div>

      <div style={{ position: "relative", flex: 1, isolation: "isolate" }}>
        <MapCanvas
          runs={runs}
          heat={heat}
          mode={mode}
          theme={theme}
          playbackRunIndex={playback.runIndex}
          playbackPointIndex={playback.pointIndex}
          playbackSpeed={playback.speed}
          playing={playback.playing}
          selectedId={pickedRun?.id ?? null}
          onPick={pickRuns}
        />
        {picked && pickedRun && (
          <RunCard
            run={pickedRun}
            position={picked.index + 1}
            count={picked.runs.length}
            onStep={(by) =>
              setPicked({ ...picked, index: (picked.index + by + picked.runs.length) % picked.runs.length })
            }
            onPlay={() => {
              changeMode("playback");
              playback.playFrom(Math.max(0, runs.findIndex((r) => r.id === pickedRun.id)));
            }}
            onClose={closeCard}
            p={p}
          />
        )}
      </div>
    </div>
  );
}

const VIEW_LABELS: Record<ViewMode, string> = { static: "All runs", heat: "Heat", playback: "Playback" };

function HeatKey({ levels, p }: { levels: HeatLevel[]; p: Palette }) {
  return (
    <div style={{ marginTop: 12, fontSize: 11 }}>
      <div style={{ color: p.muted, marginBottom: 6 }}>Runs along each street</div>
      <ul style={{ display: "grid", gridTemplateColumns: `repeat(${levels.length}, 1fr)`, gap: 2, listStyle: "none", fontVariantNumeric: "tabular-nums" }}>
        {levels.map(({ from, to }, i) => (
          <li key={from}>
            <span style={{ display: "block", height: 8, background: p.heat[i], marginBottom: 4 }} />
            {from === to ? from : `${from}–${to}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

const monthOf = (run: Run) => Number(run.date.slice(5, 7)) - 1;

const runsInYear = (runs: Run[], year: string) => (year === "all" ? runs : runs.filter((r) => r.date.startsWith(year)));

function SectionHead({ number, title, p }: { number: string; title: string; p: Palette }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 14,
        borderTop: `1px solid ${p.ink}`,
        paddingTop: 8,
        marginBottom: 12,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.12em",
        textTransform: "uppercase",
      }}
    >
      <span style={{ color: p.red }}>{number}</span>
      <span>{title}</span>
    </div>
  );
}

function labelStyle(p: Palette): React.CSSProperties {
  return { fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: p.muted };
}

function cellStyle(active: boolean, p: Palette): React.CSSProperties {
  return {
    border: `1px solid ${p.ink}`,
    borderRadius: 0,
    background: active ? p.ink : p.bg,
    color: active ? p.onInk : p.ink,
    cursor: "pointer",
    fontFamily: FONT,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
  };
}

function rowStyle(active: boolean, p: Palette): React.CSSProperties {
  return {
    display: "flex",
    justifyContent: "space-between",
    textAlign: "left",
    padding: "7px 10px",
    border: "none",
    borderBottom: `1px solid ${p.faint}`,
    cursor: "pointer",
    background: active ? p.ink : "transparent",
    color: active ? p.onInk : p.ink,
    fontFamily: FONT,
    fontSize: 13,
    fontVariantNumeric: "tabular-nums",
  };
}
