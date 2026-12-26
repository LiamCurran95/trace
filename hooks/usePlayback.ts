"use client";

// Advances a cursor (run index + point index) through the chronologically-sorted,
// filtered run list, driving the map's Playback mode.

import { useCallback, useEffect, useRef, useState } from "react";
import type { Run } from "@/lib/types";

export type PlaybackState = {
  playing: boolean;
  runIndex: number;
  pointIndex: number;
  speed: number;
  progress: number; // 0..1 across the whole sequence
  toggle: () => void;
  play: () => void;
  pause: () => void;
  setSpeed: (s: number) => void;
  scrubTo: (fraction: number) => void;
  playFrom: (runIndex: number) => void;
  reset: () => void;
};

export function usePlayback(runs: Run[]): PlaybackState {
  const totalPoints = runs.reduce((sum, r) => sum + r.points.length, 0) || 1;

  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0); // flat index across all points
  const [speed, setSpeed] = useState(1);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  // Reset when the underlying run set changes (e.g. year filter changed) —
  // adjusted during render, per React's guidance, instead of in an effect.
  const [prevRuns, setPrevRuns] = useState(runs);
  if (prevRuns !== runs) {
    setPrevRuns(runs);
    setCursor(0);
    setPlaying(false);
  }

  useEffect(() => {
    if (!playing) {
      lastTsRef.current = null;
      return;
    }
    const pointsPerSecond = 18 * speed;

    const tick = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;
      setCursor((c) => {
        const next = c + dt * pointsPerSecond;
        if (next >= totalPoints) {
          setPlaying(false);
          return totalPoints - 1;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, speed, totalPoints]);

  const { runIndex, pointIndex } = flatToRunPoint(runs, cursor);

  return {
    playing,
    runIndex,
    pointIndex,
    speed,
    progress: totalPoints <= 1 ? 0 : cursor / (totalPoints - 1),
    toggle: useCallback(() => setPlaying((p) => !p), []),
    play: useCallback(() => setPlaying(true), []),
    pause: useCallback(() => setPlaying(false), []),
    setSpeed,
    scrubTo: useCallback(
      (fraction: number) => setCursor(fraction * (totalPoints - 1)),
      [totalPoints]
    ),
    playFrom: useCallback(
      (runIndex: number) => {
        setCursor(runs.slice(0, runIndex).reduce((sum, r) => sum + r.points.length, 0));
        setPlaying(true);
      },
      [runs]
    ),
    reset: useCallback(() => {
      setCursor(0);
      setPlaying(false);
    }, []),
  };
}

function flatToRunPoint(runs: Run[], cursor: number) {
  let remaining = cursor;
  for (let i = 0; i < runs.length; i++) {
    const len = runs[i].points.length;
    if (remaining < len) {
      return { runIndex: i, pointIndex: Math.max(0, Math.floor(remaining)) };
    }
    remaining -= len;
  }
  return { runIndex: Math.max(0, runs.length - 1), pointIndex: (runs.at(-1)?.points.length ?? 1) - 1 };
}
