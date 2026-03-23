import { useCallback, useEffect, useRef, useState } from "react";

function wsBaseUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const { protocol, hostname, port } = window.location;
  if (hostname === "localhost" && port === "5173") return "ws://localhost:3847";
  const wsProto = protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${window.location.host}`;
}

function apiPath(path) {
  const base = import.meta.env.VITE_API_ORIGIN || "";
  return `${base}${path}`;
}

function samplesPath(path) {
  const base = import.meta.env.VITE_API_ORIGIN || "";
  return `${base}/samples${path.startsWith("/") ? path : `/${path}`}`;
}

export function usePlc() {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [state, setState] = useState({});
  const [program, setProgram] = useState(null);
  const [scanMs, setScanMs] = useState(100);
  const [error, setError] = useState(null);
  const [tickSeq, setTickSeq] = useState(0);
  const wsRef = useRef(null);
  const wsEverOpenedRef = useRef(false);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;
    const url = wsBaseUrl();
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      wsEverOpenedRef.current = true;
      setConnected(true);
      setReconnecting(false);
      setError(null);
    };

    ws.onclose = () => {
      setConnected(false);
      setReconnecting(wsEverOpenedRef.current);
      wsRef.current = null;
    };

    ws.onerror = () => {
      setError("WebSocket error — is the server running on port 3847?");
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "hello" || msg.type === "program") {
          if (msg.program) setProgram(msg.program);
          if (msg.state) setState(msg.state);
          if (msg.scanMs != null) setScanMs(msg.scanMs);
        } else if (msg.type === "tick" && msg.state) {
          setState(msg.state);
          if (msg.scanMs != null) setScanMs(msg.scanMs);
          setTickSeq((n) => n + 1);
        }
      } catch {
        /* ignore */
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      wsRef.current?.close();
    };
  }, [connect]);

  const setInput = useCallback(async (address, value) => {
    const res = await fetch(apiPath("/api/input"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, value }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || res.statusText);
    }
    const s = await res.json();
    setState(s);
  }, []);

  const resetOutputs = useCallback(async () => {
    const res = await fetch(apiPath("/api/reset-outputs"), { method: "POST" });
    if (!res.ok) throw new Error(res.statusText);
    const s = await res.json();
    setState(s);
    return s;
  }, []);

  const saveProgram = useCallback(async (body) => {
    const res = await fetch(apiPath("/api/program"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || res.statusText);
    setProgram(j);
    return j;
  }, []);

  const reloadProgram = useCallback(async () => {
    const res = await fetch(apiPath("/api/program"));
    if (!res.ok) throw new Error(res.statusText);
    const p = await res.json();
    setProgram(p);
    return p;
  }, []);

  const fetchSampleProgramText = useCallback(async (filename) => {
    const res = await fetch(samplesPath(filename));
    if (!res.ok) throw new Error(`Sample ${filename}: ${res.statusText}`);
    return res.text();
  }, []);

  const fetchState = useCallback(async () => {
    const res = await fetch(apiPath("/api/state"));
    if (!res.ok) throw new Error(res.statusText);
    return res.json();
  }, []);

  return {
    connected,
    reconnecting,
    state,
    program,
    scanMs,
    tickSeq,
    error,
    reconnect: connect,
    setInput,
    resetOutputs,
    saveProgram,
    reloadProgram,
    fetchSampleProgramText,
    fetchState,
  };
}
