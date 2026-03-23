import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const api = env.VITE_API_TARGET || env.VITE_API_ORIGIN || "http://localhost:3847";

  return {
    plugins: [react()],
    server: {
      port: Number(env.VITE_DEV_PORT) || 5173,
      proxy: {
        "/api": { target: api, changeOrigin: true },
        "/samples": { target: api, changeOrigin: true },
      },
    },
  };
});
