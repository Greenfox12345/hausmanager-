// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect, useRef } from "react";

afterEach(cleanup);
const probeLabel = "Client-Testharness bereit";

function HarnessProbe() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(() => {});
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} role="status">{probeLabel}</div>;
}

describe("resources client harness", () => {
  it("renders automatic JSX without a React global and supplies DOM matchers/ResizeObserver", () => {
    render(<HarnessProbe />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Client-Testharness bereit");
    expect(typeof ResizeObserver).toBe("function");
  });
  it("contains only dummy storage/service environment before any client import", () => {
    expect(process.env.DATABASE_URL).toBe("mysql://test:test@127.0.0.1:1/test_db_does_not_exist");
    expect(process.env.BUILT_IN_FORGE_API_KEY).toBe("test-only-not-a-real-key");
  });
});
