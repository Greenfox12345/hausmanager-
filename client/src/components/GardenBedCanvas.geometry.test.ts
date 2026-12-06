import { describe, expect, it } from "vitest";
import { dimensionsOf, resizeShapeWithFixedVisualTopLeft, moveShapeWithinVisibleBounds, resizeShapeWithFixedOpposite, rotateAround, visiblePositionBounds } from "./GardenBedCanvas";

const visualOpposite = (shape: { x: number; y: number; width: number; height: number }, corner: "top-left" | "top-right" | "bottom-left" | "bottom-right", rotation: number) => {
  const local = { x: corner.includes("left") ? shape.x + shape.width : shape.x, y: corner.includes("top") ? shape.y + shape.height : shape.y };
  return rotateAround(local, { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 }, rotation);
};

describe("Eckgriff-Geometrie im Beetplan", () => {
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
  const cursorFor = (shape: { x: number; y: number; width: number; height: number }, corner: typeof corners[number], rotation: number) => {
    const center = { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
    const local = { x: corner.includes("left") ? shape.x - 8 : shape.x + shape.width + 8, y: corner.includes("top") ? shape.y - 8 : shape.y + shape.height + 8 };
    return rotateAround(local, center, rotation);
  };

  it.each([0, 45, 90, 135, 180, 225, 270, 315])("hält bei allen Eckgriffen den Gegenpunkt bei %i° stabil", (rotation) => {
    const old = { x: 80, y: 70, width: 60, height: 40 };
    for (const corner of corners) {
      const before = visualOpposite(old, corner, rotation);
      const next = resizeShapeWithFixedOpposite(old, corner, cursorFor(old, corner, rotation), rotation, 300, 200);
      const after = visualOpposite(next, corner, rotation);
      expect(Math.abs(after.x - before.x)).toBeLessThan(0.001);
      expect(Math.abs(after.y - before.y)).toBeLessThan(0.001);
    }
  });

  it("hält bei 45° auch in einem nicht quadratisch skalierten Beet beide sichtbaren Diagonalpunkte korrekt", () => {
    const old = { x: 50, y: 25, width: 50, height: 30 };
    const rotation = 45;
    const scaleX = 1.5;
    const scaleY = 0.75;
    const toPixel = (point: { x: number; y: number }) => ({ x: point.x * scaleX, y: point.y * scaleY });
    const fromPixel = (point: { x: number; y: number }) => ({ x: point.x / scaleX, y: point.y / scaleY });
    const visualPoint = (shape: typeof old, point: { x: number; y: number }) => rotateAround(toPixel(point), toPixel({ x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 }), rotation);
    const fixedBefore = visualPoint(old, { x: old.x, y: old.y });
    const pointer = rotateAround({ x: fixedBefore.x + 100, y: fixedBefore.y + 55 }, fixedBefore, rotation);
    const next = resizeShapeWithFixedOpposite(old, "bottom-right", fromPixel(pointer), rotation, 300, 200, scaleX, scaleY);
    const fixedAfter = visualPoint(next, { x: next.x, y: next.y });
    const draggedAfter = visualPoint(next, { x: next.x + next.width, y: next.y + next.height });

    expect(Math.abs(fixedAfter.x - fixedBefore.x)).toBeLessThan(0.001);
    expect(Math.abs(fixedAfter.y - fixedBefore.y)).toBeLessThan(0.001);
    expect(Math.abs(draggedAfter.x - pointer.x)).toBeLessThan(0.001);
    expect(Math.abs(draggedAfter.y - pointer.y)).toBeLessThan(0.001);
  });

  it.each([0, 45, 90])("ermöglicht einer Fläche bei %i° das sichtbare Anlegen an oberer und unterer Beetkante", (rotation) => {
    const shape = { width: 60, height: 40 };
    const bounds = visiblePositionBounds(shape, rotation, 300, 200);
    const angle = rotation * Math.PI / 180;
    const visibleHeight = Math.abs(shape.width * Math.sin(angle)) + Math.abs(shape.height * Math.cos(angle));
    expect(bounds.minY - (visibleHeight - shape.height) / 2).toBeLessThan(0.001);
    expect(bounds.maxY + (visibleHeight + shape.height) / 2).toBeCloseTo(200, 6);
  });

  it("berechnet die sichtbaren Grenzen einer 45°-Fläche im verzerrten Beet-Pixelraum", () => {
    const shape = { width: 60, height: 40 };
    const scaleX = 2;
    const scaleY = 1;
    const bounds = visiblePositionBounds(shape, 45, 300, 200, scaleX, scaleY);
    const visiblePixelHeight = (shape.width * scaleX + shape.height * scaleY) / Math.sqrt(2);
    expect(bounds.minY + shape.height / 2 - visiblePixelHeight / (2 * scaleY)).toBeCloseTo(0, 6);
    expect(bounds.maxY + shape.height / 2 + visiblePixelHeight / (2 * scaleY)).toBeCloseTo(200, 6);
  });

  it.each([0, 45, 90])("behält bei %i° den tatsächlichen Greifpunkt und nutzt beide vertikalen Grenzen", (rotation) => {
    const shape = { x: 60, y: 70, width: 60, height: 40 };
    const scaleX = 2;
    const scaleY = 1;
    const pointerFromCenter = { x: 18, y: -11 };
    const bounds = visiblePositionBounds(shape, rotation, 300, 200, scaleX, scaleY);
    const atTop = moveShapeWithinVisibleBounds(shape, rotation, { x: 0, y: 0 }, pointerFromCenter, 300, 200, scaleX, scaleY);
    const atBottom = moveShapeWithinVisibleBounds(shape, rotation, { x: 300, y: 200 }, pointerFromCenter, 300, 200, scaleX, scaleY);
    expect(atTop.y).toBeCloseTo(bounds.minY, 6);
    expect(atBottom.y).toBeCloseTo(bounds.maxY, 6);
  });
});


describe("historical geometry and anisotropic inline anchors", () => {
  it("derives only missing historical side from stored actual area without writing", () => {
    const old = { footprintWidthCm: 20, footprintHeightCm: null, footprintAreaCm2: 1000 };
    expect(dimensionsOf(old as any)).toEqual({ width: 20, height: 50 });
    expect(old).toEqual({ footprintWidthCm: 20, footprintHeightCm: null, footprintAreaCm2: 1000 });
    expect(dimensionsOf({ footprintWidthCm: null, footprintHeightCm: 25, footprintAreaCm2: 1000 } as any)).toEqual({ width: 40, height: 25 });
  });
  it.each([0,45,90,135,180,225,270,315])("inline keeps visual upper-left anchor at %i degrees in pixel space", rotation => {
    const old = { x: 20, y: 30, width: 80, height: 40 }; const sx = 2, sy = .75;
    const next = resizeShapeWithFixedVisualTopLeft(old, { width: 45, height: 30 }, rotation, sx, sy);
    const anchor = (shape: typeof old) => rotateAround({ x: shape.x*sx, y: shape.y*sy }, { x: (shape.x+shape.width/2)*sx, y: (shape.y+shape.height/2)*sy }, rotation);
    const a = anchor(old), b = anchor(next); expect(a.x).toBeCloseTo(b.x, 6); expect(a.y).toBeCloseTo(b.y, 6);
  });
});


describe("bounded resizing preserves opposite corner", () => {
  it.each([0,45,90,135,180,225,270,315])("keeps opposite even below minimum or beyond maximum at %i°", rotation => {
    const old = { x: 90, y: 80, width: 50, height: 40 };
    for (const corner of ["top-left", "top-right", "bottom-left", "bottom-right"] as const) {
      for (const cursor of [{ x: -50000, y: -50000 }, { x: 120, y: 100 }]) {
        const next = resizeShapeWithFixedOpposite(old, corner, cursor, rotation, 300, 200);
        const before = visualOpposite(old, corner, rotation), after = visualOpposite(next, corner, rotation);
        expect(before.x).toBeCloseTo(after.x, 6); expect(before.y).toBeCloseTo(after.y, 6);
        expect(next.width).toBeGreaterThanOrEqual(12); expect(next.height).toBeGreaterThanOrEqual(12);
        expect(next.width).toBeLessThanOrEqual(5000); expect(next.height).toBeLessThanOrEqual(5000);
      }
    }
  });
});
