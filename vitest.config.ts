import { defineConfig } from "vitest/config";
import path from "path";
import { protectTestEnvironment, UNIT_DATABASE_URL } from "./beta-integration.resources.test-environment";

const templateRoot = path.resolve(import.meta.dirname);

// Config runs before setup/test imports. Never inherit a production DB URL.
process.env.NODE_ENV = "test";
process.env.BETA_INTEGRATION_RESOURCES_TEST_MODE = "unit";
protectTestEnvironment(process.env);

export default defineConfig({
  root: templateRoot,
  envDir: false,
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.test.ts", "server/**/*.spec.ts", "client/**/*.test.ts", "client/**/*.test.tsx"],
    exclude: ["server/**/*.integration.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: UNIT_DATABASE_URL,
      BETA_INTEGRATION_RESOURCES_TEST_MODE: "unit",
    },
  },
});
