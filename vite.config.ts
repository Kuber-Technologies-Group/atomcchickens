import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    // The Node API (server/) runs on :3000 during development (override with API_URL).
    // changeOrigin stays false so the API sees the browser's Host and its same-origin check passes.
    proxy: {
      "/api": { target: process.env.API_URL ?? "http://localhost:3000", changeOrigin: false },
      "/uploads": { target: process.env.API_URL ?? "http://localhost:3000", changeOrigin: false },
    },
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
