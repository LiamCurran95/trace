"use client";

// Draws the filtered runs as Mapbox polylines: all at once (static), coloured by
// how often each street is run (heat), or progressively revealed (playback).
// During playback the camera follows the tip of the run being drawn. In the static
// view, clicking a line picks the runs under it.

import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { Run, ViewMode } from "@/lib/types";
import type { Heat } from "@/lib/heat";
import { palettes, type Theme } from "@/lib/palette";

// How closely the camera follows. Faster playback zooms out and tightens the
// follow, so the tip stays on screen.
const followZoom = (speed: number) => 14 - Math.log2(speed) / 2;
const followLagSeconds = (speed: number) => 0.3 / Math.sqrt(speed);

// How near a click has to land to a line; fingers get more room than a mouse.
const pickRadiusPx = () => (window.matchMedia("(pointer: coarse)").matches ? 14 : 6);

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";

export function MapCanvas({
  runs,
  heat,
  mode,
  theme,
  playbackRunIndex,
  playbackPointIndex,
  playbackSpeed,
  playing,
  selectedId,
  onPick,
}: {
  runs: Run[];
  heat: Heat | null; // set in heat mode only
  mode: ViewMode;
  theme: Theme;
  playbackRunIndex: number;
  playbackPointIndex: number;
  playbackSpeed: number;
  playing: boolean;
  selectedId: string | null;
  onPick: (runIds: string[]) => void; // every run under the click; empty for bare map
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const loadedRef = useRef(false);
  const pickRef = useRef({ mode, onPick });
  useEffect(() => {
    pickRef.current = { mode, onPick };
  }, [mode, onPick]);
  const followRef = useRef({
    target: null as [number, number] | null,
    zoom: null as number | null, // null once the user picks their own zoom
    lag: followLagSeconds(1),
    released: false, // the user dragged away; picked up again at the next run or play
    pointerDown: false,
    wheelUntil: 0,
    frame: null as number | null,
  });

  // Init map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style:
        theme === "dark"
          ? "mapbox://styles/mapbox/dark-v11"
          : "mapbox://styles/mapbox/light-v11",
      center: [-6.2603, 53.3498],
      zoom: 12,
    });
    mapRef.current = map;

    // The user's own gestures win over the follow camera.
    const follow = followRef.current;
    const container = map.getCanvasContainer();
    const onPointerDown = () => (follow.pointerDown = true);
    const onPointerUp = () => (follow.pointerDown = false);
    const onWheel = () => (follow.wheelUntil = performance.now() + 300);
    container.addEventListener("pointerdown", onPointerDown, { capture: true });
    container.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    map.on("dragstart", (e) => {
      if (e.originalEvent) follow.released = true;
    });
    map.on("zoomstart", (e) => {
      // Mapbox sets this for user gestures, but its types leave it out.
      if ((e as { originalEvent?: Event }).originalEvent) follow.zoom = null;
    });

    const runIdsNear = ({ x, y }: mapboxgl.Point) => {
      if (!loadedRef.current || pickRef.current.mode !== "static") return [];
      const r = pickRadiusPx();
      const features = map.queryRenderedFeatures(
        [
          [x - r, y - r],
          [x + r, y + r],
        ],
        { layers: ["runs-line"] }
      );
      // A run can come back once per map tile it crosses.
      return [...new Set(features.map((f) => String((f as { properties?: { id?: string } | null }).properties?.id)))];
    };
    map.on("click", (e) => {
      if (pickRef.current.mode === "static") pickRef.current.onPick(runIdsNear(e.point));
    });
    map.on("mousemove", (e) => {
      map.getCanvas().style.cursor = runIdsNear(e.point).length > 0 ? "pointer" : "";
    });

    map.on("load", () => {
      loadedRef.current = true;
      map.addSource("runs", { type: "geojson", data: emptyFC() });
      map.addLayer({
        id: "runs-line",
        type: "line",
        source: "runs",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": palettes[theme].red,
          "line-width": 2.5,
        },
      });
      map.addLayer({
        id: "selected-line",
        type: "line",
        source: "runs",
        filter: ["==", ["get", "id"], ""],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": palettes[theme].ink, "line-width": 4 },
      });
      map.addSource("heat", { type: "geojson", data: emptyFC() });
      map.addLayer({
        id: "heat-line",
        type: "line",
        source: "heat",
        // The most-run streets go on top.
        layout: { "line-join": "round", "line-cap": "round", "line-sort-key": ["get", "level"] },
        paint: {
          "line-color": ["match", ["get", "level"], 0, palettes[theme].heat[0], 1, palettes[theme].heat[1], 2, palettes[theme].heat[2], palettes[theme].heat[3]],
          "line-width": ["+", 2, ["get", "level"]],
        },
      });
      map.addSource("tip", { type: "geojson", data: emptyFC() });
      map.addLayer({
        id: "tip-point",
        type: "circle",
        source: "tip",
        paint: {
          "circle-radius": 6,
          "circle-color": palettes[theme].red,
          "circle-stroke-width": 2,
          "circle-stroke-color": palettes[theme].bg,
        },
      });
      render();
      highlight();
      if (mode === "playback") startFollowing();
      else fitToRuns();
    });
    return () => {
      stopFollowing();
      follow.pointerDown = false;
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  function render() {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    const lineFeatures = [];

    for (let i = 0; mode !== "heat" && i < runs.length; i++) {
      const run = runs[i];
      let points = run.points;
      if (mode === "playback") {
        if (i > playbackRunIndex) continue;
        if (i === playbackRunIndex) points = run.points.slice(0, playbackPointIndex + 1);
      }
      if (points.length < 2) continue;
      lineFeatures.push({
        type: "Feature" as const,
        properties: { id: run.id },
        geometry: { type: "LineString" as const, coordinates: points },
      });
    }

    const source = map.getSource("runs") as mapboxgl.GeoJSONSource | undefined;
    source?.setData({ type: "FeatureCollection", features: lineFeatures });

    const heatSource = map.getSource("heat") as mapboxgl.GeoJSONSource | undefined;
    heatSource?.setData({
      type: "FeatureCollection",
      features: (heat?.lines ?? []).map(({ level, points }) => ({
        type: "Feature",
        properties: { level },
        geometry: { type: "LineString", coordinates: points },
      })),
    });

    const tipSource = map.getSource("tip") as mapboxgl.GeoJSONSource | undefined;
    if (mode === "playback" && runs[playbackRunIndex]) {
      const run = runs[playbackRunIndex];
      const tip = run.points[Math.min(playbackPointIndex, run.points.length - 1)];
      tipSource?.setData({
        type: "FeatureCollection",
        features: tip
          ? [
              {
                type: "Feature",
                properties: {},
                geometry: { type: "Point", coordinates: tip },
              },
            ]
          : [],
      });
    } else {
      tipSource?.setData(emptyFC());
    }
  }

  // The picked run is drawn in ink over the others, which fade back.
  function highlight() {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    map.setFilter("selected-line", ["==", ["get", "id"], selectedId ?? ""]);
    map.setPaintProperty("runs-line", "line-color", selectedId ? palettes[theme].redFaded : palettes[theme].red);
  }

  function fitToRuns() {
    const map = mapRef.current;
    if (!map || !loadedRef.current || runs.length === 0) return;
    const bounds = new mapboxgl.LngLatBounds();
    runs.forEach((r) => r.points.forEach((p) => bounds.extend(p)));
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 60, duration: 400, maxZoom: 15 });
    }
  }

  function stopFollowing() {
    const follow = followRef.current;
    if (follow.frame != null) cancelAnimationFrame(follow.frame);
    follow.frame = null;
  }

  // Glide towards the target every frame, and stop once there, so a paused map
  // can be panned freely.
  function startFollowing() {
    const follow = followRef.current;
    if (follow.frame != null || !loadedRef.current) return;
    mapRef.current?.stop(); // end any fit-to-runs animation

    let last = performance.now();
    const step = (now: number) => {
      const map = mapRef.current;
      follow.frame = null;
      if (!map || !follow.target || follow.released) return;
      const dt = Math.max(0, now - last) / 1000;
      last = now;

      const userActive = follow.pointerDown || now < follow.wheelUntil || map.isMoving();
      if (!userActive) {
        const target = mapboxgl.LngLat.convert(follow.target);
        const center = map.getCenter();
        const zoom = map.getZoom();
        const targetZoom = follow.zoom ?? zoom;
        const from = map.project(center);
        const to = map.project(target);
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        const { clientWidth, clientHeight } = map.getContainer();

        // Nearby runs are glided to; a run in another city is cut to.
        const far = distance > 3 * Math.max(clientWidth, clientHeight);
        const arrived = distance < 0.5 && Math.abs(targetZoom - zoom) < 0.005;
        if (far || arrived) {
          map.jumpTo({ center: target, zoom: targetZoom });
          return;
        }
        const t = 1 - Math.exp(-dt / follow.lag);
        map.jumpTo({
          center: [center.lng + (target.lng - center.lng) * t, center.lat + (target.lat - center.lat) * t],
          zoom: zoom + (targetZoom - zoom) * t,
        });
      }
      follow.frame = requestAnimationFrame(step);
    };
    follow.frame = requestAnimationFrame(step);
  }

  // Re-render line/tip data on every change (including playback ticks).
  useEffect(() => {
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, heat, mode, playbackRunIndex, playbackPointIndex]);

  useEffect(() => {
    highlight();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // The all-runs and heat views fit every run; they refit when the run set changes
  // (e.g. year filter) and on the way back from playback, but not when switching
  // between the two.
  const inPlayback = mode === "playback";
  useEffect(() => {
    if (!inPlayback) fitToRuns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, inPlayback]);

  // Entering playback or changing speed sets the zoom, replacing the user's own.
  useEffect(() => {
    followRef.current.zoom = followZoom(playbackSpeed);
    followRef.current.lag = followLagSeconds(playbackSpeed);
  }, [mode, playbackSpeed]);

  // Each new run, or pressing play, picks the camera back up if the user had
  // dragged away.
  useEffect(() => {
    followRef.current.released = false;
  }, [runs, mode, playbackRunIndex, playing]);

  // Point the camera at the tip as it moves.
  useEffect(() => {
    const points = mode === "playback" ? runs[playbackRunIndex]?.points : undefined;
    const tip = points?.[Math.min(playbackPointIndex, points.length - 1)];
    followRef.current.target = tip ?? null;
    if (tip) startFollowing();
    else stopFollowing();
  }, [runs, mode, playbackRunIndex, playbackPointIndex, playbackSpeed]);

  return <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />;
}

function emptyFC() {
  return { type: "FeatureCollection" as const, features: [] };
}
