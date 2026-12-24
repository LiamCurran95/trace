# Trace

Every run I've logged, mapped and replayed. Trace draws each run as a line on a Mapbox map, with year filters and an animated playback that redraws the runs in order. Run data comes from Strava.

**Live:** https://trace-liamcurran.vercel.app · **[Try the demo](https://trace-liamcurran.vercel.app/?demo)**, with sample runs and no sign-in.

## Demo mode

Add `?demo` to the URL to open the map with a made-up runner's history around Berlin: about three and a half years of runs on real streets and paths. Demo mode reads only bundled data, so it makes no database, OAuth or Strava calls and needs no sign-in. The page sends no `X-Frame-Options` or `frame-ancestors` header, so it can be embedded in an iframe.

- `lib/demo-routes.json`: twelve base routes, snapped to real paths with the Mapbox walking directions API.
- `lib/demo.ts`: builds the runs from those routes with a seeded random generator, so every visitor sees the same history.
- `scripts/generate-demo-routes.mjs`: regenerates the base routes. Run `node scripts/generate-demo-routes.mjs` (it reads `NEXT_PUBLIC_MAPBOX_TOKEN` from `.env.local`).

## How it works

- **Sign-in:** Auth.js with Strava OAuth and token refresh (`auth.ts`).
- **Data:** a signed-in user imports their history (`app/api/strava/import`), and Strava webhooks keep it current (`app/api/strava/webhook`). Activities are stored in PostgreSQL through Drizzle (`db/`).
- **Map:** `components/MapCanvas.tsx` draws the runs with Mapbox GL, and follows the current run during playback. `hooks/usePlayback.ts` drives the playback.

## Running it

```bash
pnpm install
cp .env.local.example .env.local   # fill in the Strava app, database and Mapbox token
pnpm dev
```

Open http://localhost:3000, or http://localhost:3000/?demo for demo mode, which only needs `NEXT_PUBLIC_MAPBOX_TOKEN`.

| Command      | What it does          |
| ------------ | --------------------- |
| `pnpm dev`   | Runs the dev server   |
| `pnpm build` | Builds for production |
| `pnpm lint`  | Runs ESLint           |

Trace is an independent project and isn't affiliated with or endorsed by Strava. Powered by Strava.
