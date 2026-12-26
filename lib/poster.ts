// The poster: every run as a small outline on one sheet, in the proportions of A
// paper. It is built as an SVG string, which is the vector download and is also
// drawn to a canvas for the PNG.

import type { Run } from "@/lib/types";
import { FONT, type Palette } from "@/lib/palette";

export const POSTER_WIDTH = 1000;
export const POSTER_HEIGHT = 1414;

const MARGIN = 60;
const GRID_TOP = 300;
const GRID_BOTTOM = 1250;
const CELL_FILL = 0.72; // how much of its cell an outline takes up
const MIN_STEP = 0.4; // points closer together than this can't be seen in print

type Box = { x: number; y: number; size: number };

const escapeXml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] ?? c);

// The fewest columns whose rows still fit, which gives the largest cells.
export const gridFor = (count: number, width: number, height: number) => {
  let columns = 1;
  while (Math.ceil(count / columns) * (width / columns) > height) columns++;
  return { columns, rows: Math.ceil(count / columns), cell: width / columns };
};

// One run scaled to fill its box, north up.
const outline = (points: [number, number][], { x, y, size }: Box) => {
  const lngScale = Math.cos((points[0][1] * Math.PI) / 180); // longitude degrees shrink away from the equator
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const flat = points.map(([lng, lat]) => {
    const px = lng * lngScale;
    const py = -lat;
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
    return [px, py];
  });
  const scale = size / (Math.max(maxX - minX, maxY - minY) || 1); // a treadmill run may not move at all
  const left = x + (size - (maxX - minX) * scale) / 2;
  const top = y + (size - (maxY - minY) * scale) / 2;

  let d = "";
  let lastX = Infinity;
  let lastY = Infinity;
  flat.forEach(([px, py], i) => {
    const sx = left + (px - minX) * scale;
    const sy = top + (py - minY) * scale;
    if (i > 0 && i < flat.length - 1 && Math.hypot(sx - lastX, sy - lastY) < MIN_STEP) return;
    d += `${i === 0 ? "M" : "L"}${sx.toFixed(1)} ${sy.toFixed(1)}`;
    lastX = sx;
    lastY = sy;
  });
  return d;
};

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function posterSvg({ runs, title, name, p }: { runs: Run[]; title: string; name?: string | null; p: Palette }) {
  const drawn = runs.filter((r) => r.points.length > 1);
  const width = POSTER_WIDTH - MARGIN * 2;
  const { columns, rows, cell } = gridFor(drawn.length, width, GRID_BOTTOM - GRID_TOP);
  const top = GRID_TOP + (GRID_BOTTOM - GRID_TOP - rows * cell) / 2;
  const size = cell * CELL_FILL;
  const inset = (cell - size) / 2;
  const stroke = Math.min(3, Math.max(0.5, cell * 0.025));

  const paths = drawn
    .map((run, i) => {
      const x = MARGIN + (i % columns) * cell + inset;
      const y = top + Math.floor(i / columns) * cell + inset;
      return `<path d="${outline(run.points, { x, y, size })}"/>`;
    })
    .join("");

  const totalKm = runs.reduce((sum, r) => sum + r.distanceKm, 0);
  const longest = runs.reduce((max, r) => Math.max(max, r.distanceKm), 0);
  const facts: [string, string][] = [
    ["Runs", runs.length.toLocaleString("en-GB")],
    ["Distance", `${Math.round(totalKm).toLocaleString("en-GB")} km`],
    ["Longest", `${longest.toFixed(1)} km`],
    ["First", runs.length > 0 ? formatDate(runs[0].date) : "-"],
    ["Last", runs.length > 0 ? formatDate(runs[runs.length - 1].date) : "-"],
  ];
  const column = width / facts.length;
  const factText = facts
    .map(([label, value], i) => {
      const x = MARGIN + i * column;
      return (
        `<text x="${x}" y="1302" font-size="11" font-weight="700" letter-spacing="1.5" fill="${p.muted}">${label.toUpperCase()}</text>` +
        `<text x="${x}" y="1328" font-size="20" font-weight="700" fill="${p.ink}">${value}</text>`
      );
    })
    .join("");
  const right = POSTER_WIDTH - MARGIN;
  const small = `font-size="11" font-weight="700" letter-spacing="1.5"`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${POSTER_WIDTH} ${POSTER_HEIGHT}" width="${POSTER_WIDTH}" height="${POSTER_HEIGHT}" font-family="${escapeXml(FONT)}">`,
    `<rect width="100%" height="100%" fill="${p.bg}"/>`,
    `<rect width="100%" height="24" fill="${p.red}"/>`,
    `<path d="M${MARGIN} 72H${right}M${MARGIN} 1276H${right}M${MARGIN} 1354H${right}" stroke="${p.ink}"/>`,
    `<text x="${MARGIN}" y="96" ${small} fill="${p.ink}">TRACE</text>`,
    name ? `<text x="${right}" y="96" text-anchor="end" ${small} fill="${p.ink}">${escapeXml(name.toUpperCase())}</text>` : "",
    `<text x="${MARGIN - 8}" y="248" font-size="170" font-weight="700" letter-spacing="-8" fill="${p.ink}">${escapeXml(title)}</text>`,
    `<g fill="none" stroke="${p.red}" stroke-width="${stroke.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round">${paths}</g>`,
    factText,
    `<text x="${MARGIN}" y="1378" ${small} fill="${p.muted}">POWERED BY STRAVA</text>`,
    `</svg>`,
  ].join("");
}

const PNG_SCALE = 3; // 3000 × 4242 px: about A4 at 360 dpi, and within iOS Safari's canvas limit

export async function posterPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = POSTER_WIDTH * PNG_SCALE;
    canvas.height = POSTER_HEIGHT * PNG_SCALE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
