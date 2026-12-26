// Heat view: how many different runs passed each stretch of road. Every run is
// walked in short, even steps over a grid; each stretch is then coloured by the
// number of runs that came within a cell of it, so GPS wobble and the two sides
// of a street count as the same place.

import type { Run } from "@/lib/types";

type Point = [number, number];

const CELL_M = 25;
const STEP_M = 20;
const M_PER_DEGREE = 111_320;

export type HeatLevel = { from: number; to: number }; // runs, inclusive
export type HeatLine = { level: number; points: Point[] }; // level indexes Heat.levels
export type Heat = { levels: HeatLevel[]; lines: HeatLine[] };

const MAX_LEVELS = 4;

const cellOf = ([lng, lat]: Point): [number, number] => {
  const y = Math.floor((lat * M_PER_DEGREE) / CELL_M);
  // One width per row of cells, so neighbours in a row line up.
  const lngScale = Math.cos((((y + 0.5) * CELL_M) / M_PER_DEGREE) * (Math.PI / 180));
  return [Math.floor((lng * M_PER_DEGREE * lngScale) / CELL_M), y];
};

// x and y both fit well inside 2^22 either side of zero, so this stays an exact integer.
const keyOf = (x: number, y: number) => x * 4_194_304 + y;

const walk = (points: Point[]): Point[] => {
  const steps: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [lngA, latA] = points[i];
    const [lngB, latB] = points[i + 1];
    const dx = (lngB - lngA) * M_PER_DEGREE * Math.cos((latA * Math.PI) / 180);
    const dy = (latB - latA) * M_PER_DEGREE;
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP_M));
    for (let j = 0; j < count; j++) {
      steps.push([lngA + ((lngB - lngA) * j) / count, latA + ((latB - latA) * j) / count]);
    }
  }
  if (points.length > 0) steps.push(points[points.length - 1]);
  return steps;
};

// Splits the counts into bands that each cover about the same length of street,
// so the colours spread out whether runs are bunched on a few roads or not.
export const heatLevels = (counts: ArrayLike<number>): HeatLevel[] => {
  const sorted = Uint32Array.from(counts).sort();
  if (sorted.length === 0) return [];
  const tops = new Set<number>();
  for (let i = 1; i <= MAX_LEVELS; i++) tops.add(sorted[Math.ceil((sorted.length * i) / MAX_LEVELS) - 1]);
  return [...tops].map((to, i, all) => ({ from: i === 0 ? sorted[0] : all[i - 1] + 1, to }));
};

export const buildHeat = (runs: Run[]): Heat => {
  const walks = runs.filter((r) => r.points.length > 1).map((r) => walk(r.points));

  // Number the cells runs went through, and keep each step's cell number.
  const ids = new Map<number, number>();
  const xs: number[] = [];
  const ys: number[] = [];
  const stepCells = walks.map((steps) =>
    Uint32Array.from(steps, (step) => {
      const [x, y] = cellOf(step);
      const key = keyOf(x, y);
      let id = ids.get(key);
      if (id === undefined) {
        id = xs.length;
        ids.set(key, id);
        xs.push(x);
        ys.push(y);
      }
      return id;
    })
  );

  // Each cell's neighbours that runs also went through, itself included.
  const nearby = xs.map((x, id) => {
    const found: number[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const other = ids.get(keyOf(x + dx, ys[id] + dy));
        if (other !== undefined) found.push(other);
      }
    }
    return found;
  });

  // A run counts once per cell, however many laps it did.
  const counts = new Uint32Array(xs.length);
  const countedBy = new Int32Array(xs.length).fill(-1);
  stepCells.forEach((cells, run) => {
    let last = -1;
    for (const cell of cells) {
      if (cell === last) continue;
      last = cell;
      for (const near of nearby[cell]) {
        if (countedBy[near] === run) continue;
        countedBy[near] = run;
        counts[near]++;
      }
    }
  });

  const levels = heatLevels(counts);
  const levelOf = Uint8Array.from(counts, (count) => levels.findIndex(({ to }) => count <= to));
  const lines: HeatLine[] = [];
  walks.forEach((steps, run) => {
    let current = null as HeatLine | null;
    steps.forEach((step, i) => {
      const level = levelOf[stepCells[run][i]];
      if (current?.level === level) {
        current.points.push(step);
        return;
      }
      current?.points.push(step); // meet the next stretch, so there is no gap
      current = { level, points: [step] };
      lines.push(current);
    });
  });
  return { levels, lines: lines.filter((line) => line.points.length > 1) };
};
