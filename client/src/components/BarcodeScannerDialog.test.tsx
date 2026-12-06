// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BarcodeScannerDialog } from "./BarcodeScannerDialog";

let decodeCallback: ((result: { getText: () => string } | null, error: Error | null, controls: { stop: () => void }) => void) | undefined;
const stop = vi.fn();
const oscillatorStart = vi.fn();
const oscillatorStop = vi.fn();
const createOscillator = vi.fn(() => ({
  type: "sine",
  frequency: { setValueAtTime: vi.fn() },
  connect: vi.fn(),
  start: oscillatorStart,
  stop: oscillatorStop,
}));

vi.mock("@/hooks/useBetaAccess", async () => {
 const fixture = await import("@/hooks/beta-integration.warehouse.test-fixture");
 return { useBetaAccess: fixture.mockWarehouseAccess };
});
vi.mock("@zxing/browser", () => ({
  BrowserMultiFormatReader: class {
    decodeFromConstraints = vi.fn(async (_constraints: unknown, _video: unknown, callback: typeof decodeCallback) => {
      decodeCallback = callback;
      return { stop };
    });
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | { defaultValue?: string }) =>
      typeof options === "string" ? options : options?.defaultValue ?? key,
  }),
}));

class FakeAudioContext {
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  resume = vi.fn(async () => undefined);
  close = vi.fn(async () => undefined);
  createOscillator = createOscillator;
  createGain = () => ({
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  });
}

describe("BarcodeScannerDialog Kamera-Feedback", () => {
  const onOpenChange = vi.fn();
  const onDetected = vi.fn();
  const vibrate = vi.fn();

  beforeEach(() => {
    decodeCallback = undefined;
    stop.mockClear();
    onOpenChange.mockClear();
    onDetected.mockClear();
    vibrate.mockClear();
    createOscillator.mockClear();
    oscillatorStart.mockClear();
    oscillatorStop.mockClear();
    Object.defineProperty(window, "AudioContext", { configurable: true, value: FakeAudioContext });
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrate });
  });

  afterEach(() => vi.useRealTimers());

  it("zeigt Erfolg, vibriert und leitet nach einem Kamera-Scan weiter", async () => {
    render(<BarcodeScannerDialog open onOpenChange={onOpenChange} onDetected={onDetected} />);

    fireEvent.click(screen.getByRole("button", { name: "Kamera" }));
    await waitFor(() => expect(decodeCallback).toBeTypeOf("function"));

    act(() => decodeCallback?.({ getText: () => "4006381333931" }, null, { stop }));
    expect(stop).toHaveBeenCalled();
    expect(screen.getByText("Barcode erkannt")).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledWith([40, 35, 90]);
    expect(createOscillator).toHaveBeenCalledTimes(1);
    expect(oscillatorStart).toHaveBeenCalledTimes(1);
    expect(oscillatorStop).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onDetected).toHaveBeenCalledWith("4006381333931", { continuous: false });
    }, { timeout: 1000 });
  });

  it("erfasst im Inventurmodus verschiedene Codes fortlaufend und unterdrückt direkte Mehrfachscans", async () => {
    onDetected.mockResolvedValue({ label: "Mehl" });
    render(<BarcodeScannerDialog open onOpenChange={onOpenChange} onDetected={onDetected} />);

    fireEvent.click(screen.getByRole("button", { name: "Kamera" }));
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() => expect(decodeCallback).toBeTypeOf("function"));

    act(() => decodeCallback?.({ getText: () => "4006381333931" }, null, { stop }));
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("4006381333931", { continuous: true }));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByText("Mehl")).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 550));
    act(() => decodeCallback?.({ getText: () => "4006381333931" }, null, { stop }));
    expect(onDetected).toHaveBeenCalledTimes(1);

    act(() => decodeCallback?.({ getText: () => "978020137962" }, null, { stop }));
    await waitFor(() => expect(onDetected).toHaveBeenCalledWith("978020137962", { continuous: true }));
    expect(onDetected).toHaveBeenCalledTimes(2);
  });
});
