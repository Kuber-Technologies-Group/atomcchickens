import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Vite doesn't put .env values into process.env for this file, so load them here.
  // A real environment variable still wins over the .env files.
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  // Only used when VITE_API_URL is empty: the dev server then forwards /api and /uploads to the API.
  const apiTarget = env.API_URL || "http://localhost:3000";

  return {
    server: {
      host: "::",
      port: 8080,
      // changeOrigin stays false so the API sees the browser's Host and its same-origin check passes.
      proxy: {
        "/api": { target: apiTarget, changeOrigin: false },
        "/uploads": { target: apiTarget, changeOrigin: false },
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
  };
});
