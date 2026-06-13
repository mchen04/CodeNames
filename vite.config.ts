import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The client is a static SPA built to /dist and served by Vercel.
// The realtime backend is the PartyKit server in /party (deployed separately).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
  build: {
    target: "es2020",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          motion: ["framer-motion"],
          vendor: ["react", "react-dom", "partysocket"],
        },
      },
    },
  },
});
