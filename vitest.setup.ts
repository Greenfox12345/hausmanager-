import { beforeAll } from "vitest";
import { protectTestEnvironment } from "./beta-integration.resources.test-environment";

/** The synchronous call is deliberately BEFORE imports of test modules. */
function protectDatabase() {
  protectTestEnvironment(process.env, process.env.BETA_INTEGRATION_RESOURCES_TEST_MODE !== "unit");
}
protectDatabase();
// Keep the previous lifecycle guard too, in case a suite changes its environment.
beforeAll(protectDatabase);

// Technical DOM polyfill: available independently of the database branch.
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverMock implements ResizeObserver {
    constructor(_callback: ResizeObserverCallback) {}
    observe(_target: Element, _options?: ResizeObserverOptions): void {}
    unobserve(_target: Element): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverMock;
}
