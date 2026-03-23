# PLC Simulator

Online ladder-style PLC simulator with a React front end and Node.js scan engine. **The PLC starts with no rungs** (empty project)—you **create** or **import** logic first, like an empty Figma file. State streams over WebSockets; the API loads programs and forces inputs.

**Target PLCs:** Exports (JSON, PLCopen-style XML, `.lad`) are for **interchange**. This engine implements a **defined boolean ladder subset**; every real PLC vendor has different runtimes, addressing, and features. **Always re-import, re-simulate, and validate** in the vendor IDE and on hardware—no tool can guarantee identical behavior on all devices.

## Quick start

```bash
npm install
npm run dev
```

- **API + WebSocket:** [http://localhost:3847](http://localhost:3847)
- **React (Vite):** [http://localhost:5173](http://localhost:5173)

Open the Vite URL in your browser. The client proxies `/api/*` to the server and connects the WebSocket directly to port `3847`.

### Environment variables

- **`server/.env`** — optional; not committed. Copy `server/.env.example` → `server/.env` to override `PORT` / `NODE_ENV`. Loaded via `dotenv` from `server/.env` regardless of process cwd.
- **`client/.env.development`** — committed defaults for local dev. `VITE_API_TARGET` drives the Vite `/api` proxy; `VITE_API_ORIGIN` / `VITE_WS_URL` are used by the React app. Override locally or use `client/.env.development.local` (gitignored). See `client/.env.example` for all keys.
- **`client/.env.production`** — empty `VITE_*` defaults for same-origin builds when the UI is served from Express.

### Production-style single server

```bash
npm run build
npm start
```

Then open [http://localhost:3847](http://localhost:3847) (Express serves `client/dist`).

## Program model

- **Addresses:** Boolean `I*`, `Q*`, `M*` only where referenced (e.g. `I0`, `I0_0` / IEC `I0.0`). No fixed 8-bit image—the process table grows from your ladder.
- **Rungs:** Evaluated top to bottom each scan. Each rung sets one `output` from OR of `branches`; each branch is AND of `contacts`.
- **Contact:** `{ "address": "I0", "nc": false }` — `nc: true` is normally closed (conducts when the bit is false).

Optional single-branch form: omit `branches` and set `contacts` on the rung.

`scanMs` must be between 20 and 2000.

- **Program standard v1:** optional `schemaVersion`, `meta`, per-rung `coilType`: `out` (default), `set`, `reset`. **IEC-style addresses** in JSON use `I0_0` (same meaning as `I0.0`); the engine normalizes dots to underscores.
- **Samples:** see `samples/README.md`. Runnable subset: `samples/elevator_5stop.program.v1.json` (served at `/samples/...` when the server is running). I/O tag list: `samples/elevator_5stop.io-map.json`. JSON Schema: `schema/program.v1.schema.json`.

## Design system

Shared tokens live in `client/src/design-system/tokens.css`. Components (`Button`, `Panel`, `ToggleSwitch`, `StatusLED`, `Badge`, `TextArea`) live under `client/src/design-system/` and are composed in `App.jsx`.

## API

| Method | Path | Description |
|--------|------|----------------|
| GET | `/api/health` | Health check |
| GET | `/api/program` | Current program |
| PUT | `/api/program` | Replace program (JSON body) |
| GET | `/api/state` | Snapshot of all bits |
| POST | `/api/input` | Body `{ "address": "I0", "value": true }` |
| POST | `/api/reset-outputs` | Clear all `Q*` and `M*` |

WebSocket messages: `hello` on connect; `tick` each scan with `{ state, scanMs }`; `program` after a program update.

Static files under **`/samples`** (project `samples/` folder) are served for loading example programs in the UI.

### Ladder designer & interchange

- **Designer tab:** Edit rungs and contacts, live **IEC-style SVG** preview, **Import** (`.json` / wrapped canonical / `.xml` / `.lad`), **Export** to:
  - **`.plcprog.json`** — canonical wrapper `format: "plc-simulator-program-v1"` + `program` body (preferred archive).
  - **PLCopen-inspired `.ld.xml`** — LD subset (`rung` / `branch` / `contact`) for tooling; not a full PLCopen TC6 instance.
  - **`.lad`** — ASCII ladder lines (similar to `samples/*.lad`).
- **Test tab:** JSON scenarios (`steps[]` with `set`, `afterScans`, `expect`) against the live PLC API; failures show **which step**, **which address**, **expected vs actual** (ON/OFF), plus a short timing hint. **Designer → Open test bench** builds a starter scenario from addresses in your ladder; **Apply & open test bench** pushes the draft to the PLC first. **New project** in the designer clears to a blank ladder (with confirm).

### Tests

```bash
npm run test -w server
```
