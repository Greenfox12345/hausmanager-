import { isSafeTestDatabaseUrl } from "./shared/testDatabaseSafety";

export const UNIT_DATABASE_URL = "mysql://test:test@127.0.0.1:1/test_db_does_not_exist";

/** Runs synchronously, before any test module can snapshot credentials. */
export function protectTestEnvironment(
  env: Record<string, string | undefined>,
  allowDatabase = false,
): void {
  // Clear a possibly inherited production URL even when validation fails.
  env.DATABASE_URL = UNIT_DATABASE_URL;
  if (env.NODE_ENV !== "test") {
    throw new Error("Tests must run with NODE_ENV=test to prevent production database access!");
  }
  if (allowDatabase && env.TEST_DATABASE_URL) {
    if (!isSafeTestDatabaseUrl(env.TEST_DATABASE_URL)) {
      throw new Error("TEST_DATABASE_URL muss auf eine eindeutig benannte Test- oder CI-Datenbank zeigen.");
    }
    env.DATABASE_URL = env.TEST_DATABASE_URL;
  }
  // No unit/integration test may inherit real external-service credentials.
  env.JWT_SECRET = "beta-integration-resources-test-only-secret";
  env.VITE_APP_ID = "beta-integration-resources-test";
  env.OWNER_OPEN_ID = "beta-integration-resources-synthetic-owner";
  env.OWNER_NAME = "Synthetic Test Owner";
  env.BUILT_IN_FORGE_API_URL = "http://127.0.0.1:1";
  env.BUILT_IN_FORGE_API_KEY = "test-only-not-a-real-key";
  env.VITE_FRONTEND_FORGE_API_URL = "http://127.0.0.1:1";
  env.VITE_FRONTEND_FORGE_API_KEY = "test-only-not-a-real-key";
  env.OAUTH_SERVER_URL = "http://127.0.0.1:1";
  env.VITE_OAUTH_PORTAL_URL = "http://127.0.0.1:1";
}
