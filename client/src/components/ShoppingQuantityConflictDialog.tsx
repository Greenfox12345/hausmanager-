import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ShoppingQuantityRecognition } from "@shared/shoppingQuantityRecognition";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatQuantityWithUnit, type UnitOption } from "@/components/QuantityInput";

export type ShoppingQuantityValue = { name: string; quantity: number | null; unitId: number | null };

type Props = {
  original: ShoppingQuantityValue;
  detected: ShoppingQuantityRecognition;
  units: readonly UnitOption[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (value: ShoppingQuantityValue) => void;
};

/** Wird pro Konflikt frisch montiert: kein alter Entwurf beim nächsten Artikel. */
export function ShoppingQuantityConflictDialog({ original, detected, units, busy, onCancel, onConfirm }: Props) {
  const { t } = useTranslation(["shopping", "common"]);
  const detectedValue: ShoppingQuantityValue = { name: detected.name, quantity: detected.quantity, unitId: detected.unitId };
  const enteredValue: ShoppingQuantityValue = {
    name: detected.name,
    quantity: original.quantity ?? detected.quantity,
    unitId: original.unitId ?? detected.unitId,
  };
  const [choice, setChoice] = useState<"detected" | "entered" | "original">("detected");
  const [name, setName] = useState(detectedValue.name);
  // Text statt number bewahrt auch Dezimalkomma und vorübergehend leere Eingaben.
  const [quantity, setQuantity] = useState(String(detectedValue.quantity ?? ""));
  const [unitId, setUnitId] = useState(detectedValue.unitId);
  const parsedQuantity = quantity.trim() === "" ? null : Number(quantity.trim().replace(",", "."));
  const validQuantity = parsedQuantity === null || (
    /^\d+(?:[.,]\d{1,3})?$/.test(quantity.trim()) && Number.isFinite(parsedQuantity) &&
    parsedQuantity > 0 && parsedQuantity <= 9999999.999
  );
  // Fehlende/mehrdeutige Einheiten niemals stillschweigend entfernen.
  const needsUnit = detected.unresolvedUnit && choice !== "original" && unitId === null;
  const validUnit = unitId === null || units.some(unit => unit.id === unitId);
  const valid = !!name.trim() && validQuantity && validUnit && !needsUnit;

  const choose = (next: typeof choice, value: ShoppingQuantityValue) => {
    setChoice(next);
    setName(value.name);
    setQuantity(String(value.quantity ?? ""));
    setUnitId(value.unitId);
  };
  const summarize = (value: ShoppingQuantityValue) => {
    const unit = units.find(unit => unit.id === value.unitId);
    return [formatQuantityWithUnit(value.quantity, unit), value.name].filter(Boolean).join(" · ");
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onCancel(); }}>
      <DialogContent className="flex max-h-[85dvh] max-w-lg flex-col overflow-hidden p-0" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
        <DialogHeader className="shrink-0 px-6 pt-6 pr-10">
          <DialogTitle>{t("shopping:quantityRecognition.title")}</DialogTitle>
          <DialogDescription>{t("shopping:quantityRecognition.description")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto px-6 py-4">
          <div className="rounded-md bg-muted p-3 text-sm break-words">
            <span className="font-medium">{t("shopping:quantityRecognition.originalLabel")}: </span>{original.name}
          </div>
          {detected.unresolvedUnit && <p role="alert" className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm break-words">{t("shopping:quantityRecognition.missingUnit", { unit: detected.unitText })}</p>}
          <div className="grid gap-2">
            {([
              ["detected", detectedValue],
              ["entered", enteredValue],
              ["original", original],
            ] as const).map(([key, value]) => (
              <Button key={key} type="button" variant={choice === key ? "default" : "outline"} aria-pressed={choice === key} disabled={busy} className="h-auto w-full flex-col items-start whitespace-normal px-3 py-2 text-left" onClick={() => choose(key, value)}>
                <span>{t(`shopping:quantityRecognition.${key}`)}</span>
                <span className="mt-1 text-xs font-normal break-words [overflow-wrap:anywhere]">{summarize(value)}</span>
              </Button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="recognized-item-name">{t("shopping:quantityRecognition.name")}</Label>
            <Input id="recognized-item-name" value={name} disabled={busy} onChange={event => setName(event.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="recognized-item-quantity">{t("shopping:quantityRecognition.quantity")}</Label>
              <Input id="recognized-item-quantity" type="text" inputMode="decimal" value={quantity} disabled={busy} aria-invalid={!validQuantity} onChange={event => setQuantity(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="recognized-item-unit">{t("shopping:quantityRecognition.unit")}</Label>
              <Select value={unitId === null ? "__none__" : String(unitId)} disabled={busy} onValueChange={value => setUnitId(value === "__none__" ? null : Number(value))}>
                <SelectTrigger id="recognized-item-unit" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("shopping:quantityRecognition.noUnit")}</SelectItem>
                  {units.map(unit => <SelectItem key={unit.id} value={String(unit.id)}>{unit.name}{unit.symbol ? ` (${unit.symbol})` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {needsUnit && <p className="text-sm text-amber-700 dark:text-amber-300">{t("shopping:quantityRecognition.chooseUnit")}</p>}
          {(!name.trim() || !validQuantity) && <p role="alert" className="text-sm text-destructive">{t("shopping:quantityRecognition.invalid")}</p>}
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t px-6 py-4">
          <Button type="button" variant="outline" disabled={busy} className="h-auto whitespace-normal" onClick={onCancel}>{t("shopping:quantityRecognition.cancel")}</Button>
          <Button type="button" disabled={busy || !valid} className="h-auto whitespace-normal" onClick={() => onConfirm({ name: name.trim(), quantity: parsedQuantity, unitId })}>{t("shopping:quantityRecognition.confirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
