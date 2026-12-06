import { warehouseLanguage } from "@/hooks/beta-integration.warehouse.lifecycle";
import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, PackagePlus, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse as invalidateAllWarehouse } from "@/hooks/beta-integration.warehouse.access";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type QuickStockEntry = {
  stockId: number;
  itemId: number;
  itemName: string;
  quantity: string | number;
  minimumStock: string | number | null;
  locationId: number;
  locationName: string;
  unitSymbol?: string | null;
  unitName?: string | null;
};

type MovementType = "inbound" | "outbound" | "correction";

type QuickStockUpdateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  householdId: number;
  memberId: number;
  entry: QuickStockEntry | null;
};

export function QuickStockUpdateDialog({ open, onOpenChange, householdId, memberId, entry }: QuickStockUpdateDialogProps) {
  const gate = useWarehouseAccess({ householdId, memberId, scope: `${entry?.itemId}:${entry?.locationId}:${open}` });
  const { t, i18n } = useTranslation("inventory");
  const language = warehouseLanguage(i18n);
  const utils = trpc.useUtils();
  const [movementType, setMovementType] = useState<MovementType>("inbound");
  const [amount, setAmount] = useState("1");
  const [note, setNote] = useState("");

  useEffect(() => { setMovementType("inbound"); setAmount("1"); setNote(""); }, [gate.enabled, gate.generation, householdId, memberId, entry?.itemId, entry?.locationId, open]);

  const closeDialog = (nextOpen: boolean) => {
    if (!nextOpen) {
      setMovementType("inbound");
      setAmount("1");
      setNote("");
    }
    onOpenChange(nextOpen);
  };

  const recordMovement = useWarehouseMutation(trpc.warehouse.recordMovement, gate, "operator", {
    onSuccess: async () => {
      await invalidateAllWarehouse(utils, gate);
      if (!gate.current()) return; toast.success(t("warehouse.movementSaved", "Bestand erfolgreich gebucht"));
      closeDialog(false);
    },
    onError: (error) => toast.error(error.message || t("warehouse.movementError", "Bestandsbuchung fehlgeschlagen")),
  });

  const submit = () => {
    if (!entry || !gate.can(movementType === "correction" ? "manager" : "operator")) return;
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error(t("warehouse.quantityRequired", "Bitte gib eine gültige Menge ein."));
      return;
    }
    recordMovement.mutate({
      householdId,
      memberId,
      itemId: entry.itemId,
      movementType,
      quantity: parsedAmount,
      sourceLocationId: movementType === "outbound" ? entry.locationId : undefined,
      targetLocationId: movementType === "outbound" ? undefined : entry.locationId,
      correctionDelta: movementType === "correction" ? parsedAmount : undefined,
      note: note.trim() || undefined,
    });
  };

  if (!gate.enabled || !entry) return null;
  const unit = entry.unitSymbol || entry.unitName || "";
  const currentQuantity = Number(entry.quantity).toLocaleString(language, { maximumFractionDigits: 3 });

  return (
    <Dialog open={open} onOpenChange={closeDialog}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><PackagePlus className="h-5 w-5 text-primary" />{t("warehouse.quickUpdate", "Bestand direkt aktualisieren")}</DialogTitle>
          <DialogDescription>{entry.itemName} · {entry.locationName} · {t("warehouse.currentStock", { quantity: `${currentQuantity}${unit ? ` ${unit}` : ""}`, defaultValue: "Aktueller Bestand: {{quantity}}" })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>{t("warehouse.movementType", "Buchungsart")}</Label>
            <Select value={movementType} onValueChange={(value) => setMovementType(value as MovementType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="inbound"><span className="flex items-center gap-2"><ArrowDownToLine className="h-4 w-4" />{t("warehouse.inbound", "Einlagern")}</span></SelectItem>
                <SelectItem value="outbound"><span className="flex items-center gap-2"><ArrowUpFromLine className="h-4 w-4" />{t("warehouse.outbound", "Entnehmen")}</span></SelectItem>
                <SelectItem value="correction" disabled={!gate.can("manager")}><span className="flex items-center gap-2"><RefreshCw className="h-4 w-4" />{t("warehouse.correction", "Korrigieren (+)")}</span></SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="quick-stock-amount">{t("warehouse.quantity", "Menge")}{unit ? ` (${unit})` : ""}</Label>
            <Input id="quick-stock-amount" type="number" min="0.001" step="0.001" value={amount} onChange={(event) => setAmount(event.target.value)} autoFocus />
          </div>
          <div>
            <Label htmlFor="quick-stock-note">{t("warehouse.movementNote", "Notiz (optional)")}</Label>
            <Textarea id="quick-stock-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("warehouse.movementNotePlaceholder", "Grund oder Hinweis zur Bestandsänderung") } maxLength={1000} className="mt-1 min-h-20 resize-y" />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => closeDialog(false)}>{t("warehouse.cancel", "Abbrechen")}</Button>
          <Button type="button" onClick={submit} disabled={!gate.can(movementType === "correction" ? "manager" : "operator") || recordMovement.isPending}>{t("warehouse.book", "Buchen")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
