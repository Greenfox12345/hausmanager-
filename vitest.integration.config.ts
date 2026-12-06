import { defineConfig } from "vitest/config";
import path from "path";
import { protectTestEnvironment } from "./beta-integration.resources.test-environment";

const templateRoot = path.resolve(import.meta.dirname);

process.env.NODE_ENV = "test";
process.env.BETA_INTEGRATION_RESOURCES_TEST_MODE = "integration";
protectTestEnvironment(process.env, true);

/**
 * Integrationstests greifen ausschließlich über TEST_DATABASE_URL auf eine getrennte Testdatenbank zu.
 */
export default defineConfig({
  root: templateRoot,
  envDir: false,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.integration.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    env: {
      NODE_ENV: "test",
    },
  },
});
