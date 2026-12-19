"use client";

import { useEffect, useRef, useState } from "react";
import { FONT, NASA_RED, palettes } from "@/lib/palette";
import { OUTLINE_SIZE } from "@/lib/outline";

// One run on its own, or a month of runs overlaid from a shared start.
export type TraceSlide = { title: string; tracks: { d: string; distanceKm: number }[] };

const p = palettes.light;

const SECONDS_PER_KM = 325; // the simulated runner holds 5:25 /km
const HOLD_MS = 1400;
const FADE_MS = 500;
const DONE_OPACITY = 0.45; // finished runs sit back, so overlaps build up colour

// A single run is drawn slowly; the runs of a month go by quicker.
const drawMs = (distanceKm: number, alone: boolean) => (alone ? 4000 + distanceKm * 450 : 1300 + distanceKm * 170);

const pad = (n: number) => String(n).padStart(2, "0");

const clock = (seconds: number) => {
  const s = Math.floor(seconds);
  const hours = Math.floor(s / 3600);
  return `${hours ? `${hours}:` : ""}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

const label: React.CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase" };

// Reads the corner points back out of an "M1 2L3 4…" path, with the distance along the line at each.
const measure = (d: string) => {
  const points = d
    .slice(1)
    .split("L")
    .map((pair) => pair.split(" ").map(Number));
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, along, length: along[along.length - 1] };
};

// Registration marks in the corners of the drawing, as on a plotted sheet.
const CORNERS = [
  `M0 14V0H14`,
  `M${OUTLINE_SIZE - 14} 0H${OUTLINE_SIZE}V14`,
  `M${OUTLINE_SIZE} ${OUTLINE_SIZE - 14}V${OUTLINE_SIZE}H${OUTLINE_SIZE - 14}`,
  `M14 ${OUTLINE_SIZE}H0V${OUTLINE_SIZE - 14}`,
].join("");

export default function RouteTrace({ slides }: { slides: TraceSlide[] }) {
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  const alone = slide.tracks.length === 1;

  const groupRef = useRef<SVGGElement>(null);
  const lineRefs = useRef<(SVGPathElement | null)[]>([]);
  const headRef = useRef<SVGCircleElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const kmRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const group = groupRef.current;
    const head = headRef.current;
    const lines = slide.tracks.map((_, i) => lineRefs.current[i]);
    if (!group || !head || lines.some((line) => !line)) return;

    const tracks = slide.tracks.map((track, i) => {
      const line = lines[i]!;
      return { line, ...measure(track.d), distanceKm: track.distanceKm, ms: drawMs(track.distanceKm, alone) };
    });
    const totalMs = tracks.reduce((sum, track) => sum + track.ms, 0);

    // Draws the state at `elapsed` ms: earlier runs finished, one under way, the rest untouched.
    const render = (elapsed: number) => {
      let before = 0;
      let km = 0;
      let current = 0;

      tracks.forEach((track, i) => {
        const progress = Math.min(Math.max((elapsed - before) / track.ms, 0), 1);
        const last = i === tracks.length - 1;
        const done = progress === 1 && !last;
        if (progress > 0) current = i;
        before += track.ms;
        km += track.distanceKm * progress;

        // The drawn part: every corner already passed, then a last stretch up to where the runner is.
        const reached = track.length * progress;
        let next = 1;
        while (next < track.points.length - 1 && track.along[next] < reached) next++;
        const [fromX, fromY] = track.points[next - 1];
        const [toX, toY] = track.points[next];
        const part = (reached - track.along[next - 1]) / (track.along[next] - track.along[next - 1] || 1);
        const x = (fromX + (toX - fromX) * part).toFixed(1);
        const y = (fromY + (toY - fromY) * part).toFixed(1);
        const passed = track.points.slice(0, next).map(([px, py]) => `${px} ${py}`);

        track.line.setAttribute("d", progress > 0 ? `M${passed.join("L")}L${x} ${y}` : "");
        track.line.style.opacity = `${done ? DONE_OPACITY : 1}`;

        if (i === current) {
          head.setAttribute("cx", x);
          head.setAttribute("cy", y);
        }
      });

      head.style.opacity = "1";
      if (countRef.current) countRef.current.textContent = pad(current + 1);
      if (kmRef.current) kmRef.current.textContent = km.toFixed(2);
      if (timeRef.current) timeRef.current.textContent = clock(km * SECONDS_PER_KM);
    };

    // No animation for people who ask for less motion: show the finished drawing.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      render(totalMs);
      return;
    }

    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const elapsed = now - start;
      render(elapsed);

      const fade = (elapsed - totalMs - HOLD_MS) / FADE_MS;
      if (fade >= 1) {
        setIndex((i) => (i + 1) % slides.length);
        return;
      }
      group.style.opacity = `${1 - Math.max(fade, 0)}`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [slide, alone, slides.length]);

  return (
    <figure style={{ width: "100%", fontFamily: FONT, color: p.ink }}>
      <svg
        viewBox={`0 0 ${OUTLINE_SIZE} ${OUTLINE_SIZE}`}
        role="img"
        aria-label={alone ? "The outline of a run being traced" : "A month of runs traced one over another from the same start"}
        style={{ display: "block", width: "100%", height: "auto", overflow: "visible" }}
      >
        <path d={CORNERS} fill="none" stroke={p.ink} strokeWidth={1} />
        {/* Keyed so each slide mounts fresh: empty lines, full opacity. */}
        <g key={index} ref={groupRef} fill="none" strokeLinejoin="round" strokeLinecap="round">
          {slide.tracks.map((track, i) => (
            <path key={i} d={track.d} stroke={p.faint} strokeWidth={1} />
          ))}
          {/* These start empty; the animation writes the drawn part of each run into them. */}
          {slide.tracks.map((_, i) => (
            <path
              key={i}
              ref={(el) => {
                lineRefs.current[i] = el;
              }}
              stroke={NASA_RED}
              strokeWidth={alone ? 3 : 2.5}
            />
          ))}
          <circle ref={headRef} r={6} fill={p.ink} stroke={p.bg} strokeWidth={2} style={{ opacity: 0 }} />
        </g>
      </svg>

      <figcaption
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          marginTop: 16,
          borderTop: `1px solid ${p.ink}`,
          paddingTop: 8,
          fontVariantNumeric: "tabular-nums",
          ...label,
        }}
      >
        {alone ? (
          <span>
            <span style={{ color: NASA_RED }}>Run</span> {slide.title}
          </span>
        ) : (
          <span>
            <span style={{ color: NASA_RED }}>{slide.title}</span> Run <span ref={countRef}>01</span>/{pad(slide.tracks.length)}
          </span>
        )}
        {/* Keyed so the counters restart from zero with each slide. */}
        <span key={index} style={{ whiteSpace: "nowrap" }}>
          <span ref={kmRef}>0.00</span> km · <span ref={timeRef}>00:00</span>
        </span>
      </figcaption>
    </figure>
  );
}
