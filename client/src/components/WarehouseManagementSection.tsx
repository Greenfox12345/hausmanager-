import { warehouseLanguage } from "@/hooks/beta-integration.warehouse.lifecycle";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Archive, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Barcode, CircleAlert, MapPin, PackagePlus, Plus, RefreshCw, Settings2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse as invalidateAllWarehouse } from "@/hooks/beta-integration.warehouse.access";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { BarcodeLabel } from "./BarcodeLabel";

type WarehouseManagementSectionProps = {
  householdId: number;
  memberId: number;
  itemId: number;
};

type MovementType = "inbound" | "outbound" | "transfer" | "correction";

const locationValue = (id: number | null) => (id === null ? "none" : String(id));

export function WarehouseManagementSection({ householdId, memberId, itemId }: WarehouseManagementSectionProps) {
  const gate = useWarehouseAccess({ householdId, memberId, scope: String(itemId) });
  const { t, i18n } = useTranslation("inventory");
  const language = warehouseLanguage(i18n);
  const utils = trpc.useUtils();
  const [barcodeInput, setBarcodeInput] = useState("");
  const [showLocationDialog, setShowLocationDialog] = useState(false);
  const [locationName, setLocationName] = useState("");
  const [locationDescription, setLocationDescription] = useState("");
  const [parentLocationId, setParentLocationId] = useState<number | null>(null);
  const [movementType, setMovementType] = useState<MovementType>("inbound");
  const [quantity, setQuantity] = useState("1");
  const [sourceLocationId, setSourceLocationId] = useState<number | null>(null);
  const [targetLocationId, setTargetLocationId] = useState<number | null>(null);
  const [correctionDelta, setCorrectionDelta] = useState("0");
  const [movementNote, setMovementNote] = useState("");

  useEffect(() => { setShowLocationDialog(false); setBarcodeInput(""); setLocationName(""); setLocationDescription(""); setParentLocationId(null); setMovementType("inbound"); setQuantity("1"); setSourceLocationId(null); setTargetLocationId(null); setCorrectionDelta("0"); setMovementNote(""); }, [gate.enabled, gate.generation, householdId, memberId, String(itemId)]);

  const { data: locations = [] } = trpc.warehouse.listLocations.useQuery({ householdId, memberId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: stock = [] } = trpc.warehouse.listItemStock.useQuery({ householdId, memberId, itemId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: barcodes = [] } = trpc.warehouse.listBarcodes.useQuery({ householdId, memberId, itemId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: movements = [] } = trpc.warehouse.listMovements.useQuery({ householdId, memberId, itemId, limit: 12 }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });

  const invalidateWarehouse = async () => invalidateAllWarehouse(utils, gate);

  const createLocation = useWarehouseMutation(trpc.warehouse.createLocation, gate, "manager", {
    onSuccess: async (result) => {
      setShowLocationDialog(false);
      setLocationName("");
      setLocationDescription("");
      setParentLocationId(null);
      setTargetLocationId(result.id);
      await invalidateWarehouse(); if (!gate.current()) return;
      if (!gate.current()) return; toast.success(t("warehouse.locationCreated", "Lagerort angelegt"));
    },
    onError: () => toast.error(t("warehouse.locationCreateError", "Lagerort konnte nicht angelegt werden")),
  });

  const createBarcode = useWarehouseMutation(trpc.warehouse.createBarcode, gate, "operator", {
    onSuccess: async () => {
      setBarcodeInput("");
      await invalidateWarehouse(); if (!gate.current()) return;
      if (!gate.current()) return; toast.success(t("warehouse.barcodeSaved", "Barcode gespeichert"));
    },
    onError: (error) => toast.error(error.message || t("warehouse.barcodeError", "Barcode konnte nicht gespeichert werden")),
  });

  const createInternalBarcode = useWarehouseMutation(trpc.warehouse.createInternalBarcode, gate, "operator", {
    onSuccess: async () => {
      await invalidateWarehouse(); if (!gate.current()) return;
      if (!gate.current()) return; toast.success(t("warehouse.internalBarcodeCreated", "Eigenes Barcode-Etikett erstellt"));
    },
    onError: () => toast.error(t("warehouse.barcodeError", "Barcode konnte nicht gespeichert werden")),
  });

  const deleteBarcode = useWarehouseMutation(trpc.warehouse.deleteBarcode, gate, "manager", {
    onSuccess: invalidateWarehouse,
    onError: () => toast.error(t("warehouse.barcodeDeleteError", "Barcode konnte nicht entfernt werden")),
  });

  const setMinimumStock = useWarehouseMutation(trpc.warehouse.setMinimumStock, gate, "manager", {
    onSuccess: invalidateWarehouse,
    onError: () => toast.error(t("warehouse.minimumError", "Mindestbestand konnte nicht gespeichert werden")),
  });

  const recordMovement = useWarehouseMutation(trpc.warehouse.recordMovement, gate, "operator", {
    onSuccess: async () => {
      setMovementNote("");
      setCorrectionDelta("0");
      await invalidateWarehouse(); if (!gate.current()) return;
      if (!gate.current()) return; toast.success(t("warehouse.movementSaved", "Bestand erfolgreich gebucht"));
    },
    onError: (error) => toast.error(error.message || t("warehouse.movementError", "Bestandsbuchung fehlgeschlagen")),
  });

  const locationNames = useMemo(() => new Map<number, string>(locations.map((location) => [location.id, location.name])), [locations]);
  const locationPath = (locationId: number) => {
    const locationMap = new Map(locations.map((location) => [location.id, location]));
    const names: string[] = [];
    const visited = new Set<number>();
    let current = locationMap.get(locationId);
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      names.unshift(current.name);
      current = current.parentLocationId ? locationMap.get(current.parentLocationId) : undefined;
    }
    return names.join(" › ");
  };
  const unitSuffix = (entry: { unitSymbol?: string | null; unitName?: string | null }) => entry.unitSymbol || entry.unitName || "";
  const formatAmount = (amount: string | number | null, entry: { unitSymbol?: string | null; unitName?: string | null }) => `${Number(amount ?? 0).toLocaleString(language, { maximumFractionDigits: 3 })}${unitSuffix(entry) ? ` ${unitSuffix(entry)}` : ""}`;

  const submitMovement = () => {
    if (!gate.can(movementType === "correction" ? "manager" : "operator")) return;
    const parsedQuantity = Number(quantity);
    const parsedCorrection = Number(correctionDelta);
    if ((movementType !== "correction" && (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0)) || (movementType === "correction" && (!Number.isFinite(parsedCorrection) || parsedCorrection === 0))) {
      toast.error(t("warehouse.quantityRequired", "Bitte gib eine gültige Menge ein."));
      return;
    }
    recordMovement.mutate({
      householdId,
      memberId,
      itemId,
      movementType,
      quantity: movementType === "correction" ? Math.abs(parsedCorrection) : parsedQuantity,
      sourceLocationId: sourceLocationId ?? undefined,
      targetLocationId: targetLocationId ?? undefined,
      correctionDelta: movementType === "correction" ? parsedCorrection : undefined,
      note: movementNote.trim() || undefined,
    });
  };

  if (!gate.enabled) return null;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg"><Barcode className="h-5 w-5 text-primary" />{t("warehouse.barcodes", "Barcodes")}</CardTitle>
              <CardDescription>{t("warehouse.barcodesDescription", "Produktcodes hinterlegen oder eigene Code-128-Etiketten erzeugen.")}</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => createInternalBarcode.mutate({ householdId, memberId, itemId })} disabled={!gate.can("operator") || createInternalBarcode.isPending}>
              <PackagePlus className="mr-2 h-4 w-4" />{t("warehouse.createInternalBarcode", "Eigenen Code erstellen")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input disabled={!gate.can("operator")} value={barcodeInput} onChange={(event) => setBarcodeInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && barcodeInput.trim()) createBarcode.mutate({ householdId, memberId, itemId, code: barcodeInput, isPrimary: barcodes.length === 0 }); }} placeholder={t("warehouse.productCodePlaceholder", "EAN, GTIN oder anderer Produktcode")} />
            <Button type="button" variant="secondary" disabled={!gate.can("operator") || !barcodeInput.trim() || createBarcode.isPending} onClick={() => createBarcode.mutate({ householdId, memberId, itemId, code: barcodeInput, isPrimary: barcodes.length === 0 })}><Plus className="h-4 w-4" /></Button>
          </div>
          {barcodes.length === 0 ? <p className="text-sm text-muted-foreground">{t("warehouse.noBarcodes", "Für diesen Artikel ist noch kein Barcode hinterlegt.")}</p> : (
            <div className="flex flex-wrap gap-3">
              {barcodes.map((barcode) => (
                <div key={barcode.id} className="relative">
                  <BarcodeLabel value={barcode.code} label={barcode.isPrimary ? t("warehouse.primaryCode", "Hauptcode") : barcode.codeType.toUpperCase()} compact />
                  <Button disabled={!gate.can("manager")} type="button" variant="ghost" size="sm" className="absolute right-0 top-0 h-7 px-2 text-xs text-destructive" onClick={() => deleteBarcode.mutate({ householdId, memberId, barcodeId: barcode.id })}>{t("warehouse.remove", "Entfernen")}</Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg"><MapPin className="h-5 w-5 text-primary" />{t("warehouse.stockByLocation", "Bestand nach Lagerort")}</CardTitle>
              <CardDescription>{t("warehouse.stockByLocationDescription", "Mindestbestände werden pro Artikel und Lagerort überwacht.")}</CardDescription>
            </div>
            <Button disabled={!gate.can("manager")} type="button" variant="outline" size="sm" onClick={() => { if (gate.can("manager")) setShowLocationDialog(true); }}><Plus className="mr-2 h-4 w-4" />{t("warehouse.newLocation", "Lagerort")}</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {stock.length === 0 ? <p className="text-sm text-muted-foreground">{t("warehouse.noStockEntries", "Noch keinem Lagerort zugeordnet. Buche einen Zugang, um den Artikel einzulagern.")}</p> : stock.map((entry) => {
            const isLow = entry.minimumStock !== null && Number(entry.quantity) <= Number(entry.minimumStock);
            return <div key={entry.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div>
                <div className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4 text-muted-foreground" />{locationPath(entry.locationId)}{isLow && <Badge variant="destructive" className="gap-1"><CircleAlert className="h-3 w-3" />{t("warehouse.lowStock", "Mindestbestand")}</Badge>}</div>
                <p className="mt-1 text-sm text-muted-foreground">{t("warehouse.minimumStock", "Mindestbestand")}: {entry.minimumStock === null ? t("warehouse.notSet", "nicht festgelegt") : formatAmount(entry.minimumStock, entry)}</p>
              </div>
              <div className="text-lg font-semibold">{formatAmount(entry.quantity, entry)}</div>
              <Input disabled={!gate.can("manager")} className="w-28" type="number" min="0" step="0.001" defaultValue={entry.minimumStock ?? ""} placeholder={t("warehouse.minimum", "Minimum")} onBlur={(event) => { const value = event.target.value.trim(); if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) return; setMinimumStock.mutate({ householdId, memberId, itemId, locationId: entry.locationId, minimumStock: value === "" ? null : Number(value) }); }} />
            </div>;
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg"><ArrowLeftRight className="h-5 w-5 text-primary" />{t("warehouse.bookMovement", "Bestand buchen")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Select value={movementType} onValueChange={(value) => setMovementType(value as MovementType)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="inbound"><span className="flex items-center gap-2"><ArrowDownToLine className="h-4 w-4" />{t("warehouse.inbound", "Einlagern")}</span></SelectItem>
            <SelectItem value="outbound"><span className="flex items-center gap-2"><ArrowUpFromLine className="h-4 w-4" />{t("warehouse.outbound", "Entnehmen")}</span></SelectItem>
            <SelectItem value="transfer"><span className="flex items-center gap-2"><ArrowLeftRight className="h-4 w-4" />{t("warehouse.transfer", "Umlagern")}</span></SelectItem>
            <SelectItem value="correction" disabled={!gate.can("manager")}><span className="flex items-center gap-2"><RefreshCw className="h-4 w-4" />{t("warehouse.correction", "Korrigieren")}</span></SelectItem>
          </SelectContent></Select>
          <div className="grid gap-3 sm:grid-cols-2">
            {(movementType === "outbound" || movementType === "transfer") && <div><Label>{t("warehouse.sourceLocation", "Von Lagerort")}</Label><Select value={locationValue(sourceLocationId)} onValueChange={(value) => setSourceLocationId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("warehouse.selectLocation", "Lagerort wählen")} /></SelectTrigger><SelectContent>{locations.map((location) => <SelectItem key={location.id} value={String(location.id)}>{location.name}</SelectItem>)}</SelectContent></Select></div>}
            {(movementType === "inbound" || movementType === "transfer" || movementType === "correction") && <div><Label>{movementType === "correction" ? t("warehouse.location", "Lagerort") : t("warehouse.targetLocation", "Zu Lagerort")}</Label><Select value={locationValue(targetLocationId)} onValueChange={(value) => setTargetLocationId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("warehouse.selectLocation", "Lagerort wählen")} /></SelectTrigger><SelectContent>{locations.map((location) => <SelectItem key={location.id} value={String(location.id)}>{location.name}</SelectItem>)}</SelectContent></Select></div>}
            <div><Label>{movementType === "correction" ? t("warehouse.correctionDelta", "Korrektur (+ oder -)") : t("warehouse.quantity", "Menge")}</Label><Input type="number" step="0.001" value={movementType === "correction" ? correctionDelta : quantity} onChange={(event) => movementType === "correction" ? setCorrectionDelta(event.target.value) : setQuantity(event.target.value)} /></div>
            <div><Label>{t("warehouse.note", "Notiz (optional)")}</Label><Input value={movementNote} onChange={(event) => setMovementNote(event.target.value)} placeholder={t("warehouse.notePlaceholder", "z. B. Lieferung oder Verbrauch")}/></div>
          </div>
          <Button type="button" disabled={!gate.can(movementType === "correction" ? "manager" : "operator") || recordMovement.isPending || locations.length === 0} onClick={submitMovement}><Settings2 className="mr-2 h-4 w-4" />{t("warehouse.book", "Buchen")}</Button>
          {locations.length === 0 && <p className="text-sm text-muted-foreground">{t("warehouse.locationRequired", "Lege zuerst einen Lagerort an.")}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-lg">{t("warehouse.recentMovements", "Letzte Lagerbewegungen")}</CardTitle></CardHeader>
        <CardContent>{movements.length === 0 ? <p className="text-sm text-muted-foreground">{t("warehouse.noMovements", "Noch keine Lagerbewegungen vorhanden.")}</p> : <div className="space-y-2">{movements.map((movement) => <div key={movement.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0"><div><span className="font-medium">{String(t(`warehouse.movementTypes.${movement.movementType}`, { defaultValue: movement.movementType }))}</span>{movement.note && <span className="ml-2 text-muted-foreground">{movement.note}</span>}<div className="text-xs text-muted-foreground">{movement.sourceLocationId ? locationNames.get(movement.sourceLocationId) : "—"} → {movement.targetLocationId ? locationNames.get(movement.targetLocationId) : "—"}</div></div><div className="text-right"><div className="font-medium">{Number(movement.quantity).toLocaleString(language, { maximumFractionDigits: 3 })}</div><div className="text-xs text-muted-foreground">{new Date(movement.createdAt).toLocaleString(language)}</div></div></div>)}</div>}</CardContent>
      </Card>

      <Dialog open={showLocationDialog} onOpenChange={setShowLocationDialog}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.newLocation", "Neuer Lagerort")}</DialogTitle></DialogHeader><div className="space-y-4"><div><Label>{t("warehouse.locationName", "Name")}</Label><Input value={locationName} onChange={(event) => setLocationName(event.target.value)} placeholder={t("warehouse.locationPlaceholder", "z. B. Vorratsschrank")}/></div><div><Label>{t("warehouse.parentLocation", "Übergeordneter Lagerort (optional)")}</Label><Select value={locationValue(parentLocationId)} onValueChange={(value) => setParentLocationId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("warehouse.noParentLocation", "Oberste Ebene")} /></SelectTrigger><SelectContent><SelectItem value="none">{t("warehouse.noParentLocation", "Oberste Ebene")}</SelectItem>{locations.map((location) => <SelectItem key={location.id} value={String(location.id)}>{locationPath(location.id)}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("warehouse.locationDescription", "Beschreibung (optional)")}</Label><Input value={locationDescription} onChange={(event) => setLocationDescription(event.target.value)} /></div></div><DialogFooter><Button type="button" variant="outline" onClick={() => setShowLocationDialog(false)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button type="button" disabled={!gate.can("manager") || !locationName.trim() || createLocation.isPending} onClick={() => createLocation.mutate({ householdId, memberId, name: locationName, description: locationDescription.trim() || null, parentLocationId })}>{t("warehouse.saveLocation", "Lagerort speichern")}</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
