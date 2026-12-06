import { describe, expect, it } from "vitest";
import { protectTestEnvironment, UNIT_DATABASE_URL } from "../beta-integration.resources.test-environment";
import config from "../vitest.config";

const inherited = () => ({ NODE_ENV: "test", DATABASE_URL: "mysql://synthetic:synthetic@invalid.example/production", TEST_DATABASE_URL: undefined } as Record<string, string | undefined>);
const importSnapshot = process.env.DATABASE_URL;

describe("resources: production database protection before module import", () => {
  it("already uses a dummy URL when this test module is imported", () => {
    expect(importSnapshot).toBe(UNIT_DATABASE_URL);
    expect(process.env.BUILT_IN_FORGE_API_URL).toBe("http://127.0.0.1:1");
    expect(process.env.BUILT_IN_FORGE_API_KEY).toBe("test-only-not-a-real-key");
  });
  it("unit config includes client JSX tests and preserves the integration exclude", () => {
    expect(config.test?.include).toEqual(expect.arrayContaining(["server/**/*.test.ts", "server/**/*.spec.ts", "client/**/*.test.ts", "client/**/*.test.tsx"]));
    // Do not hide failing standard suites or the genuine database-free i18n lint test.
    expect(config.test?.exclude).toEqual(["server/**/*.integration.test.ts"]);
    expect(config.test?.include).toContain("server/**/*.test.ts");
    expect(config.esbuild).toMatchObject({ jsx: "automatic" });
    expect(config.envDir).toBe(false);
  });
  it("never uses an inherited DB URL for unit tests", () => {
    const env = inherited();
    protectTestEnvironment(env);
    expect(env.DATABASE_URL).toBe(UNIT_DATABASE_URL);
  });
  it("even an explicit test URL cannot enable DB in standard unit config", () => {
    const env = inherited();
    env.TEST_DATABASE_URL = "mysql://synthetic:synthetic@invalid.example/synthetic_test";
    protectTestEnvironment(env);
    expect(env.DATABASE_URL).toBe(UNIT_DATABASE_URL);
  });
  it("preserves the separate integration path's explicit validated URL", () => {
    const env = inherited();
    env.TEST_DATABASE_URL = "mysql://synthetic:synthetic@invalid.example/synthetic_ci";
    protectTestEnvironment(env, true);
    expect(env.DATABASE_URL).toBe(env.TEST_DATABASE_URL);
  });
  it("invalid integration URL fails closed after erasing inherited production URL", () => {
    const env = inherited();
    env.TEST_DATABASE_URL = "mysql://synthetic:synthetic@invalid.example/production";
    expect(() => protectTestEnvironment(env, true)).toThrow("Test- oder CI-Datenbank");
    expect(env.DATABASE_URL).toBe(UNIT_DATABASE_URL);
  });
  it("wrong NODE_ENV cannot retain a production URL", () => {
    const env = inherited();
    env.NODE_ENV = "production";
    expect(() => protectTestEnvironment(env)).toThrow("NODE_ENV=test");
    expect(env.DATABASE_URL).toBe(UNIT_DATABASE_URL);
  });
  it("provides ResizeObserver independently of database settings", () => {
    const observer = new ResizeObserver(() => {});
    expect(() => observer.disconnect()).not.toThrow();
  });
});
