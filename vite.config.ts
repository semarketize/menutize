import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

const SUPABASE_URL_FALLBACK = "https://srywjcuhdbgcsgzdwpzt.supabase.co";
const SUPABASE_PUBLISHABLE_KEY_FALLBACK = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzcnl3amN1aGRiZ2NzZ3pkd3B6dCIsInJlZiI6InNyeXdqY3VoZGJnY3NnemR3cHp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMzc4MDAsImV4cCI6MjA4NzcxMzgwMH0.7epGIRoqVAUZ6vqLhOuyzEKcPx4Hx9rgy7L2MZbq55E";
const SUPABASE_PROJECT_ID_FALLBACK = "srywjcuhdbgcsgzdwpzt";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK;
  const supabasePublishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY_FALLBACK;
  const supabaseProjectId = process.env.VITE_SUPABASE_PROJECT_ID || SUPABASE_PROJECT_ID_FALLBACK;

  return {
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(supabaseUrl),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabasePublishableKey),
      "import.meta.env.VITE_SUPABASE_PROJECT_ID": JSON.stringify(supabaseProjectId),
    },
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "react-vendor": ["react", "react-dom", "react-router-dom"],
            "supabase": ["@supabase/supabase-js"],
            "query": ["@tanstack/react-query"],
          },
        },
      },
    },
  };
});
