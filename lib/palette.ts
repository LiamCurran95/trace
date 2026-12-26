// Palette after the 1970s NASA graphics standards manual: white paper or black
// night, black rules, one red, which also draws the runs.

export type Palette = {
  bg: string; // page and sidebar
  panel: string; // raised blocks: notes, the spec table
  ink: string; // text and rules
  muted: string; // labels and captions
  faint: string; // hairlines
  red: string; // the one accent
  redFaded: string; // runs behind a picked one; solid, as see-through lines blotch where they overlap
  onInk: string; // text on an ink-filled button
  heat: [string, string, string, string]; // heat view, least to most run; checked for contrast on the map
};

export type Theme = "dark" | "light";

export const NASA_RED = "#fc3d21";

export const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

export const palettes: Record<Theme, Palette> = {
  light: {
    bg: "#ffffff",
    panel: "#f1f1ef",
    ink: "#000000",
    muted: "#6b6b6b",
    faint: "#d6d6d3",
    red: NASA_RED,
    redFaded: "#f8c3bb",
    onInk: "#ffffff",
    heat: ["#f08a78", "#fc3d21", "#b81f0b", "#6e1005"],
  },
  dark: {
    bg: "#000000",
    panel: "#141414",
    ink: "#ffffff",
    muted: "#8c8c8c",
    faint: "#333333",
    red: NASA_RED,
    redFaded: "#6b2c22",
    onInk: "#000000",
    heat: ["#a83c28", "#e8432a", "#ff8a70", "#ffd9cc"],
  },
} as const;
