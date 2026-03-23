import express from "express";
import cors from "cors";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createPlcEngine } from "./plcEngine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "../.env") });

const PORT = Number(process.env.PORT) || 3847;

const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: "512kb" }));

const plc = createPlcEngine();

function applyProgram(body) {
  const p = plc.setProgram(body);
  scheduleScan();
  broadcast({ type: "program", program: plc.getProgram(), state: plc.getState(), scanMs: plc.getScanMs() });
  return p;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/program", (_req, res) => {
  res.json(plc.getProgram());
});

app.put("/api/program", (req, res) => {
  try {
    res.json(applyProgram(req.body));
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.get("/api/state", (_req, res) => {
  res.json(plc.getState());
});

app.post("/api/input", (req, res) => {
  try {
    const { address, value } = req.body || {};
    const s = plc.setInput(address, value);
    res.json(s);
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) });
  }
});

app.post("/api/reset-outputs", (_req, res) => {
  res.json(plc.resetOutputsAndMemory());
});

const samplesDir = join(__dirname, "../../samples");
app.use("/samples", express.static(samplesDir));

const clientDist = join(__dirname, "../../client/dist");
app.use(express.static(clientDist));

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

let scanTimer = null;

function broadcast(obj) {
  const data = JSON.stringify(obj);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(data);
  }
}

function scheduleScan() {
  if (scanTimer) clearInterval(scanTimer);
  const ms = plc.getScanMs();
  scanTimer = setInterval(() => {
    const state = plc.scan();
    broadcast({ type: "tick", state, scanMs: ms });
  }, ms);
}

wss.on("connection", (ws) => {
  ws.send(
    JSON.stringify({
      type: "hello",
      program: plc.getProgram(),
      state: plc.getState(),
      scanMs: plc.getScanMs(),
    }),
  );
});

httpServer.listen(PORT, () => {
  console.log(`PLC simulator http://localhost:${PORT}`);
  scheduleScan();
});
