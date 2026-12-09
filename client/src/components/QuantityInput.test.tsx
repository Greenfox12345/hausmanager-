// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuantityInput } from "./QuantityInput";

// Nur Übersetzung ersetzen; Mengenkomponente, Helper und UI-Primitiven bleiben echt.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, fallback?: string) => fallback ?? key }),
}));

afterEach(cleanup);

function mount(value: number | null, options: { max?: number; disabled?: boolean } = {}) {
  const onChange = vi.fn();
  const onUnitChange = vi.fn();
  render(<QuantityInput
    value={value}
    onChange={onChange}
    unitId={null}
    onUnitChange={onUnitChange}
    units={[]}
    showUnitSelector={false}
    {...options}
  />);
  return { onChange, onUnitChange };
}

function increment() { return screen.getByRole("button", { name: "Menge erhöhen" }); }
function decrement() { return screen.getByRole("button", { name: "Menge verringern" }); }

describe("QuantityInput Mengenbuttons", () => {
  it.each([
    [1.1, -1, 0.1], [1.2, -1, 0.2], [1.001, -1, 0.001],
    [0.1, 1, 1.1], [0.001, 1, 1.001], [3, 1, 4],
    [null, 1, 1], [0, 1, 1],
    [0.001, -1, null], [0.125, -1, null], [1, -1, null],
    [99.999, 1, 100.999], [100.125, 1, 150.125],
    [100.125, -1, 50.125], [1000.125, 1, 1500.125],
    [1000.125, -1, 500.125],
  ] as const)("meldet für %s in Richtung %s genau %s", (value, direction, expected) => {
    const { onChange, onUnitChange } = mount(value);
    fireEvent.click(direction === 1 ? increment() : decrement());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expected);
    expect(onUnitChange).not.toHaveBeenCalled();
  });

  it.each([null, 0])("deaktiviert Minus bei %s und meldet keine Änderung", value => {
    const { onChange } = mount(value);
    expect(decrement()).toBeDisabled();
    expect(increment()).toBeEnabled();
    expect(screen.getByRole("spinbutton")).toHaveValue(value);
    fireEvent.click(decrement());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("erhält exakte Rückgabewerte und Anzeigen über mehrere kontrollierte Richtungswechsel", () => {
    const onChange = vi.fn();
    function ControlledQuantityInput() {
      const [value, setValue] = useState<number | null>(1.001);
      return <QuantityInput
        value={value}
        onChange={next => { onChange(next); setValue(next); }}
        unitId={null}
        onUnitChange={vi.fn()}
        units={[]}
        showUnitSelector={false}
      />;
    }
    render(<ControlledQuantityInput />);
    for (let cycle = 0; cycle < 10; cycle++) {
      fireEvent.click(decrement());
      expect(onChange).toHaveBeenLastCalledWith(0.001);
      expect(screen.getByRole("spinbutton")).toHaveValue(0.001);
      fireEvent.click(increment());
      expect(onChange).toHaveBeenLastCalledWith(1.001);
      expect(screen.getByRole("spinbutton")).toHaveValue(1.001);
    }
    expect(onChange).toHaveBeenCalledTimes(20);
  });

  it.each([1.1234, 0.0001])("rundet den überpräzisen Wert %s auch beim Buttonklick nicht still", value => {
    const { onChange } = mount(value);
    fireEvent.click(increment());
    fireEvent.click(decrement());
    expect(onChange.mock.calls).toEqual([[value], [value]]);
  });
});

describe("QuantityInput max und disabled", () => {
  it.each([
    [1.1, 1.2, 1.2], [1.2, 1.2, 1.2], [99.999, 100, 100],
    [100.125, 125.001, 125.001], [1000.125, 1250.125, 1250.125],
    [0, 0, 0],
  ])("kappt Plus bei %s an max=%s exakt auf %s", (value, max, expected) => {
    const { onChange } = mount(value, { max });
    fireEvent.click(increment());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it("kappt auch eine direkte Eingabe am unveränderten max-Vertrag", () => {
    const { onChange } = mount(1.1, { max: 1.125 });
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "1.2" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(1.125);
  });

  it("deaktiviert die echten Buttons, das Eingabefeld und die Einheitenauswahl", () => {
    const onChange = vi.fn();
    const onUnitChange = vi.fn();
    render(<QuantityInput
      value={1.1}
      onChange={onChange}
      unitId={null}
      onUnitChange={onUnitChange}
      units={[{ id: 1, name: "Kilogramm", symbol: "kg" }]}
      disabled
    />);
    expect(increment()).toBeDisabled();
    expect(decrement()).toBeDisabled();
    expect(screen.getByRole("spinbutton")).toBeDisabled();
    expect(screen.getByRole("combobox")).toBeDisabled();
    fireEvent.click(increment());
    fireEvent.click(decrement());
    expect(onChange).not.toHaveBeenCalled();
    expect(onUnitChange).not.toHaveBeenCalled();
  });
});

describe("QuantityInput direkte Eingabe", () => {
  it.each([
    ["1.001", 1.001], ["1.1234", 1.1234], ["", null], ["0", null],
  ] as const)("meldet für die Eingabe '%s' unverändert %s", (raw, expected) => {
    const { onChange } = mount(3);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: raw } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expected);
  });
});
