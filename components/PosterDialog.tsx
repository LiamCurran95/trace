"use client";

// Previews the poster and saves it as a PNG or SVG. Everything happens in the
// browser: no run data leaves the page.

import { useEffect, useMemo, useRef, useState } from "react";
import { MONTHS } from "@/components/MonthChart";
import type { Run } from "@/lib/types";
import { posterPng, posterSvg } from "@/lib/poster";
import { FONT, palettes, type Palette, type Theme } from "@/lib/palette";

const save = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // some browsers read it after the click
};

export function PosterDialog({
  runs,
  year,
  month,
  name,
  theme,
  onClose,
}: {
  runs: Run[];
  year: string; // "all" or YYYY
  month: number | null; // 0-11
  name?: string | null;
  theme: Theme;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [paper, setPaper] = useState<Theme>(theme);
  const [pngState, setPngState] = useState<"idle" | "saving" | "error">("idle");
  const p = palettes[theme];

  const title = posterTitle(year, month);
  const svg = useMemo(
    () => posterSvg({ runs, title, name, p: palettes[paper] }),
    [runs, title, name, paper]
  );
  const preview = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg]);
  const filename = `trace-${title.toLowerCase().replace(" ", "-")}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const savePng = async () => {
    setPngState("saving");
    try {
      save(await posterPng(svg), `${filename}.png`);
      setPngState("idle");
    } catch {
      setPngState("error");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="poster-dialog"
      aria-labelledby="poster-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // the backdrop
      }}
      style={{ background: p.bg, color: p.ink, border: `1px solid ${p.ink}`, fontFamily: FONT }}
    >
      <div className="poster-body">
        {/* A data URL built in the page, so next/image has nothing to optimise. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="poster-preview" src={preview} alt={`Poster of ${runs.length} runs`} style={{ border: `1px solid ${p.faint}` }} />
        <div className="poster-controls">
          <h2 id="poster-title" style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1 }}>
            Poster
          </h2>
          <p style={{ fontSize: 13, lineHeight: 1.5, color: p.muted }}>
            Each run, in order, drawn to fill its square. It uses the runs now on the map, so pick a year or month first to narrow it down.
          </p>
          <div role="group" aria-label="Paper" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", border: `1px solid ${p.ink}` }}>
            {(["light", "dark"] as const).map((t) => (
              <button key={t} onClick={() => setPaper(t)} aria-pressed={paper === t} style={{ ...buttonStyle(paper === t, p), border: "none" }}>
                {t === "light" ? "White" : "Black"}
              </button>
            ))}
          </div>
          <button onClick={savePng} disabled={pngState === "saving"} style={{ ...buttonStyle(true, p), opacity: pngState === "saving" ? 0.6 : 1 }}>
            {pngState === "saving" ? "Saving…" : "Save PNG"}
          </button>
          <button onClick={() => save(new Blob([svg], { type: "image/svg+xml" }), `${filename}.svg`)} style={buttonStyle(false, p)}>
            Save SVG
          </button>
          {pngState === "error" && (
            <p role="alert" style={{ fontSize: 12, color: p.red }}>
              This browser couldn&apos;t make the PNG. Save the SVG instead.
            </p>
          )}
          <button onClick={onClose} style={buttonStyle(false, p)}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}

// "Every run", "2025", "Every May" or "May 2025". Months are cut to three letters
// because the title is set large enough to fill the sheet's width.
function posterTitle(year: string, month: number | null) {
  if (month === null) return year === "all" ? "Every run" : year;
  const name = MONTHS[month].slice(0, 3);
  return year === "all" ? `Every ${name}` : `${name} ${year}`;
}

function buttonStyle(active: boolean, p: Palette): React.CSSProperties {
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
    padding: "11px 12px",
  };
}
