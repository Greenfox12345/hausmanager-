import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Expand, LockKeyhole, Pencil, Plus, RotateCw, Shrink, Sprout } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

import { useBetaAccess } from "@/hooks/useBetaAccess";
import { gardenUtilities, useGardenMutation, useGardenSession } from "@/hooks/beta-integration.garden.session";

export type BedPlanPlanting = { id: number; gardenPlantId: number; displayName: string | null; plantName: string; plantType: string; quantity: number; positionX: number | null; positionY: number | null; footprintKind: "plant" | "area" | "field"; footprintWidthCm: number | null; footprintHeightCm: number | null; footprintAreaCm2?: number | null; minimumAreaCm2?: number | null; rowSpacingCm?: number | null; lengthSpacingCm?: number | null; rotationDegrees?: number | null; plannedFor: Date | string | null; plantedAt: Date | string | null; harvestStartDays: number | null; harvestEndDays: number | null; status: "planned" | "sown" | "planted" | "harvested" | "removed"; firstHarvestAt: Date | string | null; expectedHarvestAt: Date | string | null; notes: string | null };
export type PlantingUpdateValues = { quantity?: number; positionX?: number; positionY?: number; footprintKind?: "plant" | "area" | "field"; footprintWidthCm?: number | null; footprintHeightCm?: number | null; footprintAreaCm2?: number | null; rowSpacingCm?: number | null; lengthSpacingCm?: number | null; rotationDegrees?: number; plannedFor?: Date | null; plantedAt?: Date | null; harvestStartDays?: number | null; harvestEndDays?: number | null; notes?: string | null };
type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
type Shape = { x: number; y: number; width: number; height: number };
type SpatialEffect = { relation: CompanionHint["relation"]; distance: number; isNear: boolean; other: BedPlanPlanting };
type Draft = { plantId: string; displayName: string; footprintKind: "plant" | "area" | "field"; rowSpacingCm: string; lengthSpacingCm: string; footprintWidthCm?: string; footprintHeightCm?: string; plantedAt: string; harvestStartDays: string; harvestEndDays: string; notes: string };
type CompanionHint = { id: number; sourcePlantId: number; targetPlantId: number; relation: "beneficial" | "avoid" | "neutral"; sourceName: string; targetName?: string | null; note?: string | null };
type Props = { lengthCm: number | null; widthCm: number | null; plantings: BedPlanPlanting[]; companionHints?: CompanionHint[]; labels: { title: string; noDimensions: string; planned: string; planted: string; area: string; coordinates?: string; minimumArea: string; harvest: string; addPlanting: string; fixedPosition: string; resizeHandle?: string; quantity: string; plannedFor: string; plantedAt: string; firstHarvestDays: string; lastHarvestDays: string; notes: string; confirmRevertTitle: string; confirmRevertDescription: string; confirmRevert: string; confirmDeleteTitle: string; confirmDeleteDescription: string; confirmDelete: string }; formatDate: (date: Date | string) => string; onUpdate: (plantingId: number, values: PlantingUpdateValues) => void; onDelete: (plantingId: number) => void; onAddPlanting: () => void; onStatusChange: (plantingId: number, status: "planned" | "planted") => void };

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
const positive = (value: number | null | undefined, fallback: number) => value && value > 0 ? value : fallback;
const nameOf = (planting: BedPlanPlanting) => planting.displayName?.trim() || planting.plantName;
export const dimensionsOf = (planting: BedPlanPlanting) => { const area = positive(planting.footprintAreaCm2, positive(planting.minimumAreaCm2, positive(planting.footprintWidthCm, 0) * positive(planting.footprintHeightCm, 0) || 900)); const side = Math.sqrt(area); const storedWidth = planting.footprintWidthCm; const storedHeight = planting.footprintHeightCm; return { width: positive(storedWidth, storedHeight ? area / storedHeight : side), height: positive(storedHeight, storedWidth ? area / storedWidth : side) }; };
const day = (value: Date | string | null) => value ? new Date(value).toISOString().slice(0, 10) : "";
const number = (value: string) => value.trim() ? Number(value) : undefined;
const wholeCentimeters = (value: string) => /^\d+$/.test(value.trim()) ? Number(value) : undefined;
const rotatedTopLeftOffset = (shape: Pick<Shape, "width" | "height">, rotationDegrees: number) => { const angle = rotationDegrees * Math.PI / 180; const halfWidth = shape.width / 2; const halfHeight = shape.height / 2; return { x: halfWidth - halfWidth * Math.cos(angle) + halfHeight * Math.sin(angle), y: halfHeight - halfWidth * Math.sin(angle) - halfHeight * Math.cos(angle) }; };
export const rotateAround = (point: { x: number; y: number }, center: { x: number; y: number }, rotationDegrees: number) => { const angle = rotationDegrees * Math.PI / 180; const dx = point.x - center.x; const dy = point.y - center.y; return { x: center.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: center.y + dx * Math.sin(angle) + dy * Math.cos(angle) }; };
const centerOf = (shape: Shape) => ({ x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 });
const pointToAreaEdgeDistance = (point: { x: number; y: number }, area: Shape) => Math.hypot(Math.max(area.x - point.x, 0, point.x - (area.x + area.width)), Math.max(area.y - point.y, 0, point.y - (area.y + area.height)));
const areaEdgeDistance = (first: Shape, second: Shape) => Math.hypot(Math.max(first.x - (second.x + second.width), second.x - (first.x + first.width), 0), Math.max(first.y - (second.y + second.height), second.y - (first.y + first.height), 0));
export const visiblePositionBounds = (shape: Pick<Shape, "width" | "height">, rotationDegrees: number, length: number, width: number, scaleX = 1, scaleY = 1) => { const angle = rotationDegrees * Math.PI / 180; const pixelWidth = shape.width * scaleX; const pixelHeight = shape.height * scaleY; const visiblePixelWidth = Math.abs(pixelWidth * Math.cos(angle)) + Math.abs(pixelHeight * Math.sin(angle)); const visiblePixelHeight = Math.abs(pixelWidth * Math.sin(angle)) + Math.abs(pixelHeight * Math.cos(angle)); const minX = (visiblePixelWidth - pixelWidth) / (2 * scaleX); const minY = (visiblePixelHeight - pixelHeight) / (2 * scaleY); const maxX = Math.max(minX, length - (visiblePixelWidth + pixelWidth) / (2 * scaleX)); const maxY = Math.max(minY, width - (visiblePixelHeight + pixelHeight) / (2 * scaleY)); return { minX, maxX, minY, maxY }; };
export const moveShapeWithinVisibleBounds = (shape: Shape, rotationDegrees: number, cursor: { x: number; y: number }, pointerFromCenter: { x: number; y: number }, length: number, width: number, scaleX = 1, scaleY = 1) => { const bounds = visiblePositionBounds(shape, rotationDegrees, length, width, scaleX, scaleY); const center = { x: cursor.x - pointerFromCenter.x, y: cursor.y - pointerFromCenter.y }; return { x: clamp(center.x - shape.width / 2, bounds.minX, bounds.maxX), y: clamp(center.y - shape.height / 2, bounds.minY, bounds.maxY) }; };
export const resizeShapeWithFixedOpposite = (old: Shape, corner: Corner, cursor: { x: number; y: number }, rotation: number, _length: number, _width: number, scaleX = 1, scaleY = 1): Shape => {
  const oldCenter = { x: (old.x + old.width / 2) * scaleX, y: (old.y + old.height / 2) * scaleY };
  const signX = corner.includes("left") ? -1 : 1;
  const signY = corner.includes("top") ? -1 : 1;
  const opposite = { x: (signX < 0 ? old.x + old.width : old.x) * scaleX, y: (signY < 0 ? old.y + old.height : old.y) * scaleY };
  const fixedVisual = rotateAround(opposite, oldCenter, rotation);
  const cursorPixel = { x: cursor.x * scaleX, y: cursor.y * scaleY };
  const localDelta = rotateAround({ x: cursorPixel.x - fixedVisual.x, y: cursorPixel.y - fixedVisual.y }, { x: 0, y: 0 }, -rotation);
  const nextWidth = clamp(signX * localDelta.x / scaleX, 12, 5000);
  const nextHeight = clamp(signY * localDelta.y / scaleY, 12, 5000);
  // Reconstruct the center from the SAME opposite corner even at minima/maxima or a crossed pointer.
  const centerDelta = rotateAround({ x: signX * nextWidth * scaleX / 2, y: signY * nextHeight * scaleY / 2 }, { x: 0, y: 0 }, rotation);
  return { x: (fixedVisual.x + centerDelta.x) / scaleX - nextWidth / 2, y: (fixedVisual.y + centerDelta.y) / scaleY - nextHeight / 2, width: nextWidth, height: nextHeight };
};

export function resizeShapeWithFixedVisualTopLeft(old: Shape, size: Pick<Shape, "width" | "height">, rotation: number, scaleX = 1, scaleY = 1): Shape {
  const oldPixel = { width: old.width * scaleX, height: old.height * scaleY };
  const newPixel = { width: size.width * scaleX, height: size.height * scaleY };
  const before = rotatedTopLeftOffset(oldPixel, rotation);
  const after = rotatedTopLeftOffset(newPixel, rotation);
  return { ...size, x: old.x + (before.x - after.x) / scaleX, y: old.y + (before.y - after.y) / scaleY };
}

export default function GardenBedCanvas(props: Props) {
  const access = useBetaAccess();
  if (!access.enabled) return null;
  return <GardenBedCanvasContent key={`${access.generation}:${access.userId}:${access.householdId}:${access.memberId}`} {...props} />;
}

function GardenBedCanvasContent({ lengthCm, widthCm, plantings, companionHints = [], labels, formatDate, onUpdate, onDelete, onAddPlanting, onStatusChange: onStatusChangeExternal }: Props) {
  const { t } = useTranslation();
  const session = useGardenSession();
  const householdId = session.householdId ?? 0;
  const memberId = session.memberId ?? 0;
  const utils = gardenUtilities(trpc.useUtils(), session);
  const emitUpdate = onUpdate; onUpdate = (id, values) => { if (session.allowed()) emitUpdate(id, values); };
  const emitDelete = onDelete; onDelete = id => { if (session.allowed()) emitDelete(id); };
  const emitAdd = onAddPlanting; onAddPlanting = () => { if (session.allowed()) emitAdd(); };
  const emitStatus = onStatusChangeExternal; onStatusChangeExternal = (id, status) => { if (session.allowed()) emitStatus(id, status); };
  const canvasRef = useRef<HTMLDivElement>(null);
  const start = useRef<Record<number, { x: number; y: number }>>({});
  const offset = useRef<Record<number, { x: number; y: number }>>({});
  const [dragging, setDragging] = useState<number | null>(null);
  const [resizing, setResizing] = useState<{ id: number; corner: Corner } | null>(null);
  const [positions, setPositions] = useState<Record<number, { x: number; y: number }>>({});
  const [sizes, setSizes] = useState<Record<number, Shape>>({});
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<BedPlanPlanting | null>(null);
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [revert, setRevert] = useState<BedPlanPlanting | null>(null);
  const [remove, setRemove] = useState<BedPlanPlanting | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [inlineMeasures, setInlineMeasures] = useState<Record<number, { width: string; height: string }>>({});
  const [analysisMode, setAnalysisMode] = useState(false);
  const { data: plants = [] } = trpc.garden.listPlants.useQuery({ householdId, memberId }, { enabled: session.enabled, trpc: { abortOnUnmount: true } });
  const updateIdentity = useGardenMutation(trpc.garden.updatePlantingIdentity, session, { onSuccess: () => utils.garden.bedPlan.invalidate() });
  const active = useMemo(() => plantings.filter(planting => !["harvested", "removed"].includes(planting.status)), [plantings]);
  const length = lengthCm ?? 1;
  const width = widthCm ?? 1;
  const hasDimensions = Boolean(lengthCm && widthCm && lengthCm > 0 && widthCm > 0);
  const fixed = (planting: BedPlanPlanting) => planting.status === "planted";
  const areaLabel = () => labels.area;
  const action = { details: t("common:actions.details"), edit: t("common:actions.edit"), save: t("common:actions.save"), cancel: t("common:actions.cancel"), delete: t("common:actions.delete") };
  const positionOf = (planting: BedPlanPlanting) => positions[planting.id] ?? { x: planting.positionX ?? 0, y: planting.positionY ?? 0 };
  const shapeOf = (planting: BedPlanPlanting): Shape => { const position = positionOf(planting); const fallback = dimensionsOf(planting); const preview = sizes[planting.id]; return { x: position.x, y: position.y, width: preview?.width ?? fallback.width, height: preview?.height ?? fallback.height }; };
  const rotationOf = (planting: BedPlanPlanting) => rotations[planting.id] ?? planting.rotationDegrees ?? 0;
  const effectsFor = (planting: BedPlanPlanting): SpatialEffect[] => active.flatMap((other) => { if (other.id === planting.id) return []; const hint = companionHints.find((candidate) => (candidate.sourcePlantId === planting.gardenPlantId && candidate.targetPlantId === other.gardenPlantId) || (candidate.targetPlantId === planting.gardenPlantId && candidate.sourcePlantId === other.gardenPlantId)); if (!hint) return []; const source = shapeOf(planting); const target = shapeOf(other); const sourceIsArea = planting.footprintKind === "area"; const targetIsArea = other.footprintKind === "area"; const distance = sourceIsArea && targetIsArea ? areaEdgeDistance(source, target) : sourceIsArea ? pointToAreaEdgeDistance(centerOf(target), source) : targetIsArea ? pointToAreaEdgeDistance(centerOf(source), target) : Math.hypot(centerOf(source).x - centerOf(target).x, centerOf(source).y - centerOf(target).y); const closeDistance = Math.max(40, (source.width + source.height + target.width + target.height) / 4); return [{ relation: hint.relation, distance, isNear: distance <= closeDistance, other }]; }).sort((a, b) => a.distance - b.distance);
  const measureFor = (planting: BedPlanPlanting) => inlineMeasures[planting.id] ?? { width: String(Math.round(shapeOf(planting).width)), height: String(Math.round(shapeOf(planting).height)) };
  const point = (event: React.PointerEvent<HTMLElement>) => { const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return null; return { x: clamp(((event.clientX - rect.left) / rect.width) * length, 0, length), y: clamp(((event.clientY - rect.top) / rect.height) * width, 0, width) }; };
  const move = (planting: BedPlanPlanting, event: React.PointerEvent<HTMLElement>) => { const cursor = point(event); const rect = canvasRef.current?.getBoundingClientRect(); if (!cursor || !rect) return null; const shape = shapeOf(planting); const pointerFromCenter = offset.current[planting.id] ?? { x: 0, y: 0 }; return moveShapeWithinVisibleBounds(shape, rotationOf(planting), cursor, pointerFromCenter, length, width, rect.width / length, rect.height / width); };
  const resize = (planting: BedPlanPlanting, corner: Corner, event: React.PointerEvent<HTMLElement>) => { const rect = canvasRef.current?.getBoundingClientRect(); const cursor = point(event); return cursor && rect ? resizeShapeWithFixedOpposite(shapeOf(planting), corner, cursor, rotationOf(planting), length, width, rect.width / length, rect.height / width) : null; };
  useEffect(() => {
    if (!resizing || !session.allowed()) return;
    const planting = active.find(candidate => candidate.id === resizing.id);
    if (!planting) return;
    const shapeAtPointer = (event: PointerEvent) => {
      if (!session.allowed()) return null;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const cursor = { x: clamp(((event.clientX - rect.left) / rect.width) * length, 0, length), y: clamp(((event.clientY - rect.top) / rect.height) * width, 0, width) };
      return resizeShapeWithFixedOpposite(shapeOf(planting), resizing.corner, cursor, rotationOf(planting), length, width, rect.width / length, rect.height / width);
    };
    const onPointerMove = (event: PointerEvent) => {
      const next = shapeAtPointer(event);
      if (!next) return;
      setPositions(current => ({ ...current, [planting.id]: { x: next.x, y: next.y } }));
      setSizes(current => ({ ...current, [planting.id]: next }));
    };
    const onPointerUp = (event: PointerEvent) => {
      const next = shapeAtPointer(event);
      setResizing(null);
      if (!next) return;
      onUpdate(planting.id, { positionX: Math.round(next.x), positionY: Math.round(next.y), footprintWidthCm: Math.round(next.width), footprintHeightCm: Math.round(next.height), footprintAreaCm2: Math.round(next.width) * Math.round(next.height) });
    };
    const onPointerCancel = () => { setResizing(null); };
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { once: true });
    return () => { window.removeEventListener("pointercancel", onPointerCancel); window.removeEventListener("pointermove", onPointerMove); window.removeEventListener("pointerup", onPointerUp); };
  }, [active, length, onUpdate, positions, resizing, rotations, sizes, width]);
  const openDetails = (planting: BedPlanPlanting, edit = false) => { if (!session.allowed()) return; const shape = shapeOf(planting); setSelected(planting); setDraft({ plantId: String(planting.gardenPlantId), displayName: planting.displayName ?? "", footprintKind: planting.footprintKind, rowSpacingCm: planting.rowSpacingCm == null ? "" : String(planting.rowSpacingCm), lengthSpacingCm: planting.lengthSpacingCm == null ? "" : String(planting.lengthSpacingCm), footprintWidthCm: String(Math.round(shape.width)), footprintHeightCm: String(Math.round(shape.height)), plantedAt: day(planting.plantedAt), harvestStartDays: planting.harvestStartDays == null ? "" : String(planting.harvestStartDays), harvestEndDays: planting.harvestEndDays == null ? "" : String(planting.harvestEndDays), notes: planting.notes ?? "" }); setEditing(edit); };
  const save = () => {
    if (!session.allowed() || !selected || !draft) return;
    const rowSpacingCm = number(draft.rowSpacingCm);
    const lengthSpacingCm = number(draft.lengthSpacingCm);
    updateIdentity.mutate({ householdId, memberId, plantingId: selected.id, plantId: Number(draft.plantId), displayName: draft.displayName.trim() || null,
      care: { footprintKind: draft.footprintKind, rowSpacingCm: draft.footprintKind === "field" ? rowSpacingCm ?? null : null,
        lengthSpacingCm: draft.footprintKind === "field" ? lengthSpacingCm ?? null : null,
        plantedAt: draft.plantedAt ? new Date(`${draft.plantedAt}T00:00:00Z`) : null,
        harvestStartDays: number(draft.harvestStartDays) ?? null, harvestEndDays: number(draft.harvestEndDays) ?? null, notes: draft.notes.trim() || null }
    }, { onSuccess: () => { if (session.allowed()) { setEditing(false); } } });
  };
  const updateDetailFootprintKind = (footprintKind: "plant" | "area" | "field") => { if (!session.allowed()) return; if (!selected || !draft) return; const rowSpacingCm = footprintKind === "field" ? number(draft.rowSpacingCm) ?? null : null; const lengthSpacingCm = footprintKind === "field" ? number(draft.lengthSpacingCm) ?? null : null; setDraft(current => current ? { ...current, footprintKind } : current); setSelected(current => current ? { ...current, footprintKind, rowSpacingCm, lengthSpacingCm } : current); onUpdate(selected.id, { footprintKind, rowSpacingCm, lengthSpacingCm }); };
  const commitDetailSpacing = (field: "rowSpacingCm" | "lengthSpacingCm") => { if (!session.allowed()) return; if (!selected || !draft || draft.footprintKind !== "field") return; const value = wholeCentimeters(draft[field]); if (!value || value <= 0) { const previous = selected[field]; setDraft(current => current ? { ...current, [field]: previous == null ? "" : String(previous) } : current); toast(t("garden:toasts.inputReset")); return; } setSelected(current => current ? { ...current, [field]: value } : current); onUpdate(selected.id, { [field]: value }); };
  const onStatusChange = (plantingId: number, status: "planned" | "planted") => { if (!session.allowed()) return; setSelected(current => current?.id === plantingId ? { ...current, status, plantedAt: status === "planted" ? current.plantedAt ?? new Date() : null } : current); onStatusChangeExternal(plantingId, status); };
  const statusControl = (planting: BedPlanPlanting) => <div className="flex items-center gap-2"><Switch checked={fixed(planting)} aria-label={`${labels.planned}/${labels.planted} ${nameOf(planting)}`} onCheckedChange={checked => { if (!checked) { setRevert(planting); return; } const plantedAt = new Date(); setSelected(current => current?.id === planting.id ? { ...current, status: "planted", plantedAt } : current); onStatusChange(planting.id, "planted"); }} /><span className="text-xs text-muted-foreground">{fixed(planting) ? labels.planted : labels.planned}</span></div>;
  const rotate = (planting: BedPlanPlanting) => { if (!session.allowed() || fixed(planting)) return; const next = (rotationOf(planting) + 45) % 360; setRotations(current => ({ ...current, [planting.id]: next })); onUpdate(planting.id, { rotationDegrees: next }); };
  const commitMeasures = (planting: BedPlanPlanting) => {
    if (!session.allowed() || fixed(planting)) return;
    const current = measureFor(planting);
    const footprintWidthCm = wholeCentimeters(current.width);
    const footprintHeightCm = wholeCentimeters(current.height);
    if (!footprintWidthCm || footprintWidthCm > 5000 || !footprintHeightCm || footprintHeightCm > 5000) {
      const shape = shapeOf(planting);
      setInlineMeasures(values => ({ ...values, [planting.id]: { width: String(Math.round(shape.width)), height: String(Math.round(shape.height)) } }));
      toast(t("garden:toasts.inputReset")); return;
    }
    const previousShape = shapeOf(planting);
    const rect = canvasRef.current?.getBoundingClientRect();
    const next = resizeShapeWithFixedVisualTopLeft(previousShape, { width: footprintWidthCm, height: footprintHeightCm }, rotationOf(planting), rect?.width ? rect.width / length : 1, rect?.height ? rect.height / width : 1);
    setInlineMeasures(values => ({ ...values, [planting.id]: { width: String(footprintWidthCm), height: String(footprintHeightCm) } }));
    setPositions(values => ({ ...values, [planting.id]: { x: next.x, y: next.y } }));
    setSizes(values => ({ ...values, [planting.id]: next }));
    onUpdate(planting.id, { positionX: Math.round(next.x), positionY: Math.round(next.y), footprintWidthCm, footprintHeightCm, footprintAreaCm2: footprintWidthCm * footprintHeightCm });
  };
  const measureEditor = (planting: BedPlanPlanting, ariaSuffix = "") => <div className="flex items-center gap-1 text-xs text-muted-foreground"><Input aria-label={`${t("garden:form.length")}${ariaSuffix}`} inputMode="numeric" pattern="[0-9]*" value={measureFor(planting).width} onChange={event => setInlineMeasures(values => ({ ...values, [planting.id]: { ...measureFor(planting), width: event.target.value } }))} onBlur={() => commitMeasures(planting)} className="h-6 w-16 px-1 text-center text-xs" /><span aria-hidden="true">cm ×</span><Input aria-label={`${t("garden:form.width")}${ariaSuffix}`} inputMode="numeric" pattern="[0-9]*" value={measureFor(planting).height} onChange={event => setInlineMeasures(values => ({ ...values, [planting.id]: { ...measureFor(planting), height: event.target.value } }))} onBlur={() => commitMeasures(planting)} className="h-6 w-16 px-1 text-center text-xs" /><span aria-hidden="true">cm =</span></div>;
  if (!session.enabled) return null;
  if (!hasDimensions) return <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{labels.noDimensions}</div>;
  const selectedCard = active.find(planting => planting.id === selectedId);
  const selectedEffects = selectedCard ? effectsFor(selectedCard) : [];
  const negativeEffects = selectedEffects.filter(effect => effect.relation === "avoid");
  const positiveEffects = selectedEffects.filter(effect => effect.relation === "beneficial");
  const effectRow = (effect: SpatialEffect, tone: "negative" | "positive") => <div key={effect.other.id} data-testid={`${tone}-effect-${selectedCard?.id}-${effect.other.id}`} className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs ${tone === "negative" ? "bg-rose-50 text-rose-950 dark:bg-rose-950/30 dark:text-rose-100" : "bg-emerald-50 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100"}`}><span className="truncate font-medium">{nameOf(effect.other)}</span><span className="shrink-0 tabular-nums">{Math.round(effect.distance)} cm</span></div>;
  const effectRows = (effects: SpatialEffect[], tone: "negative" | "positive") => <div className="space-y-2">{Array.from(effects.reduce((groups, effect) => { const group = groups.get(effect.other.plantName) ?? []; group.push(effect); groups.set(effect.other.plantName, group); return groups; }, new Map<string, SpatialEffect[]>()).entries()).sort(([first], [second]) => first.localeCompare(second)).map(([plantName, group]) => { const uniqueDistances = group.filter((effect, index, entries) => entries.findIndex(candidate => Math.round(candidate.distance) === Math.round(effect.distance)) === index); return <div key={plantName}><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{plantName}</p><div className="space-y-1.5">{uniqueDistances.slice(0, 3).map(effect => effectRow(effect, tone))}</div>{uniqueDistances.length > 3 && <details className="mt-1.5"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">+{uniqueDistances.length - 3}</summary><div className="mt-1.5 space-y-1.5">{uniqueDistances.slice(3).map(effect => effectRow(effect, tone))}</div></details>}</div>; })}</div>;
  const isBusy = dragging !== null || resizing !== null;
  const corners: Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
  const counterRotatedControlStyle = (shape: Shape, rotationDegrees: number, target: { x: number; y: number }) => { const local = rotateAround(target, { x: shape.width / 2, y: shape.height / 2 }, -rotationDegrees); return { left: `${local.x / shape.width * 100}%`, top: `${local.y / shape.height * 100}%`, transform: `translate(-50%, -50%) rotate(${-rotationDegrees}deg)`, transformOrigin: "center" }; };

  return <div className="space-y-3">
    <div className={`rounded-xl border bg-[linear-gradient(135deg,#f0fdf4_0%,#ecfccb_100%)] p-3 ${expanded ? "fixed inset-2 z-50 overflow-auto shadow-2xl" : ""}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{labels.title}</h3><div className="flex items-center gap-2"><Button type="button" size="sm" variant={analysisMode ? "default" : "outline"} onClick={() => setAnalysisMode((enabled) => !enabled)}>{t("garden:plan.analysisMode")}</Button><span className="hidden text-xs text-muted-foreground sm:inline">{t("garden:plan.resizeHint")}</span><Button size="icon" variant="outline" aria-label={labels.title} onClick={() => setExpanded(!expanded)}>{expanded ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</Button></div></div>
      <div className={expanded ? "overflow-auto pb-4" : "overflow-x-auto"}><div ref={canvasRef} data-testid="garden-bed-canvas" className={`garden-bed-canvas relative rounded-lg border bg-[size:18px_18px] transition-colors ${analysisMode ? "border-sky-300 bg-sky-100 bg-[radial-gradient(#7dd3fc_1px,transparent_1px)] dark:border-sky-800 dark:bg-sky-950" : "border-emerald-200 bg-[radial-gradient(#86efac_1px,transparent_1px)]"} ${expanded ? "min-h-[70vh] min-w-[900px]" : "aspect-[16/9] min-w-[560px]"}`}>
        {active.map(planting => { const shape = shapeOf(planting); const name = nameOf(planting); const plantingEffects = analysisMode ? effectsFor(planting) : []; const hasPositiveEffect = plantingEffects.some(effect => effect.relation === "beneficial"); const hasNegativeEffect = plantingEffects.some(effect => effect.relation === "avoid"); const selectedRelation = analysisMode && selectedCard && selectedCard.id !== planting.id ? selectedEffects.find(effect => effect.other.id === planting.id)?.relation : undefined; const isFixed = fixed(planting); const isSelected = selectedId === planting.id; const isDragging = dragging === planting.id; const isResizing = resizing?.id === planting.id; const rotation = rotationOf(planting); const showName = (shape.width / length) * 100 >= 9 && (shape.height / width) * 100 >= 8; const isField = planting.footprintKind === "field"; const fieldGridStyle = isField && planting.rowSpacingCm && planting.lengthSpacingCm ? { backgroundImage: "linear-gradient(to right, rgba(13, 148, 136, .45) 1px, transparent 1px), linear-gradient(to bottom, rgba(13, 148, 136, .45) 1px, transparent 1px)", backgroundSize: `${Math.max(2, planting.lengthSpacingCm / shape.width * 100)}% ${Math.max(2, planting.rowSpacingCm / shape.height * 100)}%` } : {}; const analysisColor = selectedRelation === "beneficial" ? "border-emerald-700 bg-emerald-300/90" : selectedRelation === "avoid" ? "border-rose-700 bg-rose-300/90" : "border-slate-500 bg-slate-300/90"; const analysisSymbols = analysisMode && (hasPositiveEffect || hasNegativeEffect) ? <div data-testid={`companion-marker-${planting.id}`} className="mb-0.5 flex shrink-0 gap-0.5">{hasPositiveEffect && <span aria-label={`${t("garden:companion.beneficial")} ${name}`} className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-emerald-600 text-[10px] font-black leading-none text-white shadow-sm">+</span>}{hasNegativeEffect && <span aria-label={`${t("garden:companion.avoid")} ${name}`} className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white bg-rose-600 text-[11px] font-black leading-none text-white shadow-sm">−</span>}</div> : null; const selectTile = () => { if (isFixed) openDetails(planting); else if (!isBusy) setSelectedId(planting.id); }; return <div key={planting.id} role="button" tabIndex={0} aria-label={name} style={{ left: `${shape.x / length * 100}%`, top: `${shape.y / width * 100}%`, width: `${shape.width / length * 100}%`, height: `${shape.height / width * 100}%`, transform: `rotate(${rotation}deg)`, zIndex: isDragging || isResizing ? 60 : isSelected ? 50 : 10, ...fieldGridStyle }} onClick={selectTile} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectTile(); } }} onPointerDown={event => { if (!session.allowed() || isFixed || resizing) return; const cursor = point(event); if (!cursor) return; event.currentTarget.setPointerCapture(event.pointerId); start.current[planting.id] = { x: event.clientX, y: event.clientY }; offset.current[planting.id] = { x: cursor.x - (shape.x + shape.width / 2), y: cursor.y - (shape.y + shape.height / 2) }; setDragging(planting.id); }} onPointerMove={event => { if (!session.allowed() || !isDragging || isFixed || resizing) return; const next = move(planting, event); if (next) setPositions(current => ({ ...current, [planting.id]: next })); }} onPointerCancel={event => { event.currentTarget.releasePointerCapture?.(event.pointerId); setDragging(null); }} onPointerUp={event => { if (!session.allowed()) return; if (isFixed) { setSelectedId(planting.id); openDetails(planting); return; } if (resizing) return; const next = move(planting, event); const moved = start.current[planting.id] ? Math.hypot(event.clientX - start.current[planting.id].x, event.clientY - start.current[planting.id].y) > 7 : false; event.currentTarget.releasePointerCapture?.(event.pointerId); setDragging(null); if (!moved) { setSelectedId(planting.id); return; } if (next) onUpdate(planting.id, { positionX: Math.round(next.x), positionY: Math.round(next.y) }); }} className={`absolute flex select-none items-center justify-center border p-1 text-[10px] shadow-sm ${analysisMode ? analysisColor : planting.footprintKind === "area" ? "rounded-xl border-lime-700 bg-lime-300/70" : isField ? "rounded-sm border-teal-700 bg-teal-100/80" : "rounded-md border-emerald-700 bg-emerald-300/80"} ${planting.footprintKind === "area" ? "rounded-xl" : isField ? "rounded-sm" : "rounded-md"} ${planting.status === "planned" ? "opacity-45" : "opacity-100"} ${isFixed ? "cursor-default" : isDragging ? "cursor-grabbing ring-2 ring-emerald-800" : "cursor-grab"} ${isSelected ? analysisMode ? "ring-2 ring-sky-700 ring-offset-2" : "ring-2 ring-emerald-800 ring-offset-2" : ""}`}>
          <div style={{ transform: `rotate(${-rotation}deg)` }} className="flex min-h-0 min-w-0 flex-col items-center justify-center text-center text-emerald-950">{planting.footprintKind === "plant" ? <><Sprout aria-label={name} className="shrink-0" style={{ width: "42%", height: "42%", minWidth: 14, minHeight: 14, maxWidth: 42, maxHeight: 42 }} />{analysisSymbols}{showName && <><span className="max-w-full truncate text-[10px] font-bold">{name}</span><span className="max-w-full truncate text-[8px]">{t(`garden:plantTypes.${planting.plantType}`)}</span></>}</> : showName ? <>{analysisSymbols}<span className="max-w-full truncate font-bold">{name}</span><span className="text-[9px]">{isField ? `${planting.rowSpacingCm ?? "–"} × ${planting.lengthSpacingCm ?? "–"} cm` : labels.area}</span></> : <>{analysisSymbols}<Sprout aria-label={name} className="h-3.5 w-3.5" /></>}</div>
          {isFixed && <LockKeyhole className="absolute bottom-1 left-1 h-3 w-3" />}
          {(showName || isFixed || isSelected) && <Button type="button" variant="ghost" size="icon" aria-label={`${action.edit} ${name}`} style={counterRotatedControlStyle(shape, rotation, { x: shape.width, y: 0 })} onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); openDetails(planting, true); }} className="absolute h-5 w-5 bg-white/45 p-0"><Pencil className="h-3 w-3" /></Button>}
          {isSelected && !isFixed && <Button type="button" size="icon" variant="secondary" aria-label={`${t("garden:plan.rotate45")} 45° ${name}`} style={counterRotatedControlStyle(shape, rotation, { x: shape.width + 14, y: -14 })} onPointerDown={event => { event.preventDefault(); event.stopPropagation(); }} onPointerUp={event => { event.preventDefault(); event.stopPropagation(); }} onClick={event => { event.preventDefault(); event.stopPropagation(); rotate(planting); }} className="absolute z-[70] h-6 w-6 rounded-full shadow-md"><RotateCw className="h-3.5 w-3.5" /></Button>}
          {isSelected && !isFixed && corners.map(corner => <button key={corner} type="button" aria-label={`${t("garden:plan.resizeHandle")} ${name}`} className={`garden-bed-handle absolute z-30 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-700 ${corner === "top-left" ? "-left-1.5 -top-1.5" : corner === "top-right" ? "-right-1.5 -top-1.5" : corner === "bottom-left" ? "-bottom-1.5 -left-1.5" : "-bottom-1.5 -right-1.5"}`} onPointerDown={event => { event.preventDefault(); event.stopPropagation(); if (session.allowed()) setResizing({ id: planting.id, corner }); }} onPointerMove={event => { if (!session.allowed() || resizing?.id !== planting.id || resizing.corner !== corner) return; const next = resize(planting, corner, event); if (next) { setPositions(current => ({ ...current, [planting.id]: { x: next.x, y: next.y } })); setSizes(current => ({ ...current, [planting.id]: next })); } }} onPointerUp={event => { if (!session.allowed() || resizing?.id !== planting.id || resizing.corner !== corner) return; const next = resize(planting, corner, event); setResizing(null); if (next) onUpdate(planting.id, { positionX: Math.round(next.x), positionY: Math.round(next.y), footprintWidthCm: Math.round(next.width), footprintHeightCm: Math.round(next.height), footprintAreaCm2: Math.round(next.width) * Math.round(next.height) }); }} />)}
        </div>; })}
      </div></div>
    </div>
    {selectedCard && <div data-testid="compact-planting-card" className={`rounded-xl border bg-card p-3 shadow-sm transition ${isBusy ? "pointer-events-none -translate-y-1 opacity-35" : "opacity-100"}`}><div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{nameOf(selectedCard)}</p>{fixed(selectedCard) ? <p className="text-xs text-muted-foreground">{Math.round(shapeOf(selectedCard).width)} cm × {Math.round(shapeOf(selectedCard).height)} cm =</p> : measureEditor(selectedCard)}<p className="text-xs text-muted-foreground">{t("garden:plan.actualArea")}: {Math.round(shapeOf(selectedCard).width * shapeOf(selectedCard).height)} cm²</p></div><Button size="sm" variant="outline" onClick={() => openDetails(selectedCard)}>{action.details}</Button></div>{negativeEffects.length > 0 && <details open className="mt-3 rounded-lg border border-rose-200 bg-rose-50/60 p-2 dark:border-rose-900 dark:bg-rose-950/20"><summary className="cursor-pointer text-sm font-semibold text-rose-800 dark:text-rose-200">{t("garden:companion.avoid")} ({negativeEffects.length})</summary><div className="mt-2">{effectRows(negativeEffects, "negative")}</div></details>}{positiveEffects.length > 0 && <details open className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 dark:border-emerald-900 dark:bg-emerald-950/20"><summary className="cursor-pointer text-sm font-semibold text-rose-800 dark:text-rose-200">{t("garden:companion.beneficial")} ({positiveEffects.length})</summary><div className="mt-2">{effectRows(positiveEffects, "positive")}</div></details>}</div>}
    <Button type="button" variant="outline" className="w-full" onClick={onAddPlanting}><Plus className="mr-2 h-4 w-4" />{labels.addPlanting}</Button>
    <div className="grid gap-2 md:grid-cols-2">{active.map(planting => <div className="rounded-lg border bg-muted/20 p-3" key={planting.id}><div className="flex justify-between gap-2"><span className="truncate text-sm font-medium">{nameOf(planting)}</span><Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => openDetails(planting, true)}><Pencil className="h-3 w-3" />{action.edit}</Button></div><div className="mt-2">{statusControl(planting)}</div>{fixed(planting) ? <><p className="mt-2 text-xs text-muted-foreground">{labels.fixedPosition}</p><p className="mt-2 text-xs text-muted-foreground">{Math.round(shapeOf(planting).width)} cm × {Math.round(shapeOf(planting).height)} cm =</p></> : <div className="mt-2">{measureEditor(planting, ` ${nameOf(planting)}`)}</div>}<p className="mt-2 text-xs text-muted-foreground">{t("garden:plan.actualArea")}: {Math.round(shapeOf(planting).width * shapeOf(planting).height)} cm²</p></div>)}</div>
    <Dialog open={Boolean(selected)} onOpenChange={isOpen => !isOpen && setSelected(null)}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{selected ? nameOf(selected) : action.details}</DialogTitle><DialogDescription>{selected?.status === "planted" ? labels.fixedPosition : action.details}</DialogDescription></DialogHeader>
        {selected && draft && (editing ? <div className="grid gap-3 sm:grid-cols-2">
          <label>{t("garden:form.plant")}<Select value={draft.plantId} onValueChange={plantId => setDraft({ ...draft, plantId })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{plants.map(plant => <SelectItem key={plant.id} value={String(plant.id)}>{plant.name}</SelectItem>)}</SelectContent></Select></label>
          <label>{t("garden:form.displayName")}<Input value={draft.displayName} onChange={event => setDraft({ ...draft, displayName: event.target.value })} /></label>
          <label>{t("garden:form.footprintKind")}<Select value={draft.footprintKind} onValueChange={(footprintKind: "plant" | "area" | "field") => setDraft({ ...draft, footprintKind })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="plant">{t("garden:form.singlePlant")}</SelectItem><SelectItem value="area">{t("garden:form.herbArea")}</SelectItem><SelectItem value="field">{t("garden:form.fieldSection")}</SelectItem></SelectContent></Select></label>
          {draft.footprintKind === "field" && <div className="grid grid-cols-2 gap-2 rounded-lg border border-teal-200 bg-teal-50/70 p-2"><label>{t("garden:form.rowSpacing")}<Input inputMode="numeric" value={draft.rowSpacingCm} onChange={event => setDraft({ ...draft, rowSpacingCm: event.target.value })} /></label><label>{t("garden:form.lengthSpacing")}<Input inputMode="numeric" value={draft.lengthSpacingCm} onChange={event => setDraft({ ...draft, lengthSpacingCm: event.target.value })} /></label></div>}
          <label>{labels.firstHarvestDays}<Input inputMode="numeric" value={draft.harvestStartDays} onChange={event => setDraft({ ...draft, harvestStartDays: event.target.value })} /></label>
          <label className="sm:col-start-1 sm:row-start-4">{labels.lastHarvestDays}<Input inputMode="numeric" value={draft.harvestEndDays} onChange={event => setDraft({ ...draft, harvestEndDays: event.target.value })} /></label>
          <label className="sm:col-start-2 sm:row-start-3">{labels.plantedAt}<Input type="date" value={draft.plantedAt} onChange={event => setDraft({ ...draft, plantedAt: event.target.value })} /></label>
          <label className="sm:col-span-2 sm:row-start-5">{labels.notes}<Textarea value={draft.notes} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></label>
        </div> : <div className="space-y-3 rounded-lg bg-muted/35 p-3 text-sm">
          <div>{statusControl(selected)}</div>
          <p>{areaLabel()}: {Math.round(shapeOf(selected).width * shapeOf(selected).height)} cm²</p>
          <label className="block space-y-1"><span>{t("garden:form.footprintKind")}</span><Select value={draft.footprintKind} onValueChange={updateDetailFootprintKind}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="plant">{t("garden:form.singlePlant")}</SelectItem><SelectItem value="area">{t("garden:form.herbArea")}</SelectItem><SelectItem value="field">{t("garden:form.fieldSection")}</SelectItem></SelectContent></Select></label>
          {draft.footprintKind === "field" && <div className="grid grid-cols-2 gap-2 rounded-lg border border-teal-200 bg-teal-50/70 p-2 dark:border-teal-900 dark:bg-teal-950/20"><label>{t("garden:form.rowSpacing")}<Input aria-label={t("garden:form.rowSpacing")} inputMode="numeric" value={draft.rowSpacingCm} onChange={event => setDraft({ ...draft, rowSpacingCm: event.target.value })} onBlur={() => commitDetailSpacing("rowSpacingCm")} /></label><label>{t("garden:form.lengthSpacing")}<Input aria-label={t("garden:form.lengthSpacing")} inputMode="numeric" value={draft.lengthSpacingCm} onChange={event => setDraft({ ...draft, lengthSpacingCm: event.target.value })} onBlur={() => commitDetailSpacing("lengthSpacingCm")} /></label></div>}
          {fixed(selected) && <p className="flex gap-1 text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" />{labels.fixedPosition}</p>}
          <p>{labels.harvest}: {selected.firstHarvestAt ? formatDate(selected.firstHarvestAt) : "–"} – {selected.expectedHarvestAt ? formatDate(selected.expectedHarvestAt) : "–"}</p>
        </div>)}
        <DialogFooter>{editing ? <><Button variant="outline" onClick={() => setEditing(false)}>{action.cancel}</Button><Button onClick={save}>{action.save}</Button></> : <><Button variant="destructive" onClick={() => setRemove(selected)}>{action.delete}</Button><Button onClick={() => selected && openDetails(selected, true)}>{action.edit}</Button></>}</DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={Boolean(revert)} onOpenChange={isOpen => !isOpen && setRevert(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{labels.confirmRevertTitle}</AlertDialogTitle><AlertDialogDescription>{labels.confirmRevertDescription}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{action.cancel}</AlertDialogCancel><AlertDialogAction onClick={() => { if (revert) onStatusChange(revert.id, "planned"); setRevert(null); }}>{labels.confirmRevert}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={Boolean(remove)} onOpenChange={isOpen => !isOpen && setRemove(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{labels.confirmDeleteTitle}</AlertDialogTitle><AlertDialogDescription>{labels.confirmDeleteDescription}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{action.cancel}</AlertDialogCancel><AlertDialogAction onClick={() => { if (remove) onDelete(remove.id); setRemove(null); setSelected(null); }}>{labels.confirmDelete}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
