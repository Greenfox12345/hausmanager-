import { useEffect, useMemo, useState } from "react";
import { useWarehouseAbortScope, warehouseLanguage } from "@/hooks/beta-integration.warehouse.lifecycle";
import { useTranslation } from "react-i18next";
import { BarcodeScannerDialog } from "@/components/BarcodeScannerDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Barcode, ClipboardCheck, PlayCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse as invalidateAllWarehouse } from "@/hooks/beta-integration.warehouse.access";

type Props = { householdId: number; memberId: number };
const parseAmount = (value: string | number | null) => Number(value ?? 0);

export function WarehouseInventoryPanel({ householdId, memberId }: Props) {
  const { t, i18n } = useTranslation("inventory");
  const language = warehouseLanguage(i18n);
  const utils = trpc.useUtils();
  const [startOpen, setStartOpen] = useState(false);
  const [sessionName, setSessionName] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const gate = useWarehouseAccess({ householdId, memberId, scope: String(selectedSessionId) });

  const barcodeScope = useWarehouseAbortScope(gate, scannerOpen ? String(selectedSessionId) : false);

  useEffect(() => { setStartOpen(false); setSessionName(""); setSelectedSessionId(null); setScannerOpen(false); }, [gate.enabled, gate.generation, householdId, memberId]);
  const { data: sessions = [] } = trpc.warehouseAdvanced.listInventorySessions.useQuery({ householdId, memberId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const activeSession = useMemo(() => sessions.find((session) => session.id === selectedSessionId) ?? sessions.find((session) => session.status === "active") ?? null, [sessions, selectedSessionId]);
  const { data: sessionData } = trpc.warehouseAdvanced.getInventorySession.useQuery({ householdId, memberId, sessionId: activeSession?.id ?? 0 }, { enabled: gate.enabled && !!activeSession, trpc: { abortOnUnmount: true } });

  useEffect(() => {
    if (gate.enabled && !selectedSessionId && activeSession?.id) setSelectedSessionId(activeSession.id);
  }, [activeSession?.id, selectedSessionId]);

  const invalidate = async () => invalidateAllWarehouse(utils, gate);

  const startSession = useWarehouseMutation(trpc.warehouseAdvanced.startInventorySession, gate, "operator", {
    onSuccess: async (result) => { setStartOpen(false); setSessionName(""); setSelectedSessionId(result.id); await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.inventoryStarted", "Inventur gestartet")); },
    onError: (error) => toast.error(error.message),
  });
  const setCount = useWarehouseMutation(trpc.warehouseAdvanced.setInventoryCount, gate, "operator", { onSuccess: invalidate, onError: (error) => toast.error(error.message) });
  const applyCorrection = useWarehouseMutation(trpc.warehouseAdvanced.applyInventoryCorrection, gate, "manager", { onSuccess: async () => { await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.inventoryCorrectionApplied", "Inventurkorrektur gebucht")); }, onError: (error) => toast.error(error.message) });
  const completeSession = useWarehouseMutation(trpc.warehouseAdvanced.completeInventorySession, gate, "manager", { onSuccess: async () => { await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.inventoryCompleted", "Inventur abgeschlossen")); }, onError: (error) => toast.error(error.message) });

  const scannedCount = async (code: string) => {
    const snapshot = { ...gate };
    if (!gate.can("operator") || !activeSession || !sessionData || activeSession.status !== "active") return { label: t("warehouse.inventoryNoActiveSession", "Keine aktive Inventur") };
    const controller = barcodeScope.start();
    try {
      const match = await utils.client.warehouse.resolveBarcode.query({ householdId, memberId, code }, { signal: controller.signal });
      if (controller.signal.aborted || !gate.current(snapshot, "operator")) return;
      if (!match) { toast.error(t("warehouse.inventoryUnknownBarcode", "Barcode ist keinem Artikel zugeordnet.")); return { label: t("warehouse.inventoryUnknown", "Unbekannter Artikel") }; }
      const entries = sessionData.entries.filter((entry) => entry.itemId === match.itemId);
      if (entries.length !== 1) { toast.error(t("warehouse.inventoryLocationRequired", "Bitte wähle den Lagerort dieses Artikels manuell aus.")); return { label: match.itemName }; }
      const entry = entries[0];
      if (entry.correctionApplied) return { label: t("warehouse.inventoryCorrectionApplied") };
      await setCount.mutateAsync({ householdId, memberId, entryId: entry.id, increment: 1 });
      if (!gate.current(snapshot, "operator")) return;
      return { label: `${match.itemName} · ${entry.locationName}` };
    } catch (error) {
      if (!controller.signal.aborted && gate.current(snapshot, "operator")) throw error;
    } finally { barcodeScope.finish(controller); }
  };

  const entries = sessionData?.entries ?? [];
  const differences = entries.filter((entry) => entry.countedQuantity !== null && parseAmount(entry.countedQuantity) !== parseAmount(entry.expectedQuantity));

  if (!gate.enabled) return null;
  return <Card className="mb-6">
    <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-lg"><ClipboardCheck className="h-5 w-5 text-primary" />{t("warehouse.inventoryAudit", "Inventur-Abgleich")}</CardTitle><CardDescription>{t("warehouse.inventoryAuditDescription", "Bestände zählen, Soll und Ist vergleichen und Differenzen kontrolliert buchen.")}</CardDescription></div><div className="flex gap-2"><Button disabled={!gate.can("operator")} variant="outline" size="sm" onClick={() => { if (gate.can("operator")) setStartOpen(true); }}><PlayCircle className="mr-2 h-4 w-4" />{t("warehouse.startInventory", "Inventur starten")}</Button>{activeSession?.status === "active" && <Button disabled={!gate.can("operator")} size="sm" onClick={() => { if (gate.can("operator")) setScannerOpen(true); }}><Barcode className="mr-2 h-4 w-4" />{t("warehouse.scanInventory", "Zählen per Scan")}</Button>}</div></div></CardHeader>
    <CardContent className="space-y-4">
      {sessions.length > 0 && <Select value={activeSession ? String(activeSession.id) : undefined} onValueChange={(value) => setSelectedSessionId(Number(value))}><SelectTrigger><SelectValue placeholder={t("warehouse.selectInventory", "Inventur wählen")} /></SelectTrigger><SelectContent>{sessions.map((session) => <SelectItem key={session.id} value={String(session.id)}>{session.name} · {t(`warehouse.inventoryStatus.${session.status}`, session.status)}</SelectItem>)}</SelectContent></Select>}
      {!activeSession ? <p className="text-sm text-muted-foreground">{t("warehouse.noInventorySessions", "Starte eine Inventur, um aktuelle Bestände mit den gezählten Mengen abzugleichen.")}</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 p-3 text-sm"><span>{t("warehouse.inventoryEntries", { count: entries.length, defaultValue: "{{count}} Positionen" })}</span><span>{t("warehouse.inventoryDifferences", { count: differences.length, defaultValue: "{{count}} Differenzen" })}</span>{activeSession.status === "active" && <Button variant="outline" size="sm" disabled={!gate.can("manager") || completeSession.isPending} onClick={() => completeSession.mutate({ householdId, memberId, sessionId: activeSession.id })}>{t("warehouse.completeInventory", "Inventur abschließen")}</Button>}</div>
        <div className="max-h-[32rem] space-y-2 overflow-y-auto">{entries.map((entry) => { const difference = entry.countedQuantity === null ? null : parseAmount(entry.countedQuantity) - parseAmount(entry.expectedQuantity); return <div key={entry.id} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[1fr_auto_auto_auto] md:items-center"><div><div className="font-medium">{entry.itemName}</div><div className="text-xs text-muted-foreground">{entry.locationName} · {parseAmount(entry.expectedQuantity).toLocaleString(language)} {entry.unitSymbol || entry.unitName || ""}</div></div><Input className="w-full md:w-28" type="number" min="0" step="0.001" defaultValue={entry.countedQuantity ?? ""} aria-label={`${entry.itemName} ${t("warehouse.countedQuantity", "Gezählte Menge")}`} disabled={!gate.can("operator") || !gate.can("operator") || activeSession.status !== "active"} onBlur={(event) => { const value = Number(event.target.value); if (event.target.value !== "" && Number.isFinite(value) && value >= 0) setCount.mutate({ householdId, memberId, entryId: entry.id, countedQuantity: value, expectedCountedQuantity: entry.countedQuantity === null ? null : parseAmount(entry.countedQuantity) }); }} /><div>{difference === null ? <Badge variant="secondary">{t("warehouse.notCounted", "Offen")}</Badge> : difference === 0 ? <Badge>{t("warehouse.matches", "Stimmt")}</Badge> : <Badge variant="destructive">{difference > 0 ? "+" : ""}{difference.toLocaleString(language)}</Badge>}</div><Button variant="outline" size="sm" disabled={entry.correctionApplied || !gate.can("manager") || difference === null || difference === 0 || activeSession.status !== "active" || applyCorrection.isPending} onClick={() => applyCorrection.mutate({ householdId, memberId, entryId: entry.id, note: t("warehouse.inventoryCorrectionNote", "Inventurkorrektur") })}><RefreshCw className="mr-2 h-3.5 w-3.5" />{t("warehouse.applyCorrection", "Korrigieren")}</Button></div>; })}</div>
      </>}
    </CardContent>
    <Dialog open={startOpen} onOpenChange={setStartOpen}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.startInventory", "Inventur starten")}</DialogTitle></DialogHeader><div><Label>{t("warehouse.inventoryName", "Bezeichnung")}</Label><Input value={sessionName} onChange={(event) => setSessionName(event.target.value)} placeholder={t("warehouse.inventoryNamePlaceholder", "z. B. Quartalsinventur")}/></div><DialogFooter><Button variant="outline" onClick={() => setStartOpen(false)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button disabled={!gate.can("operator") || !sessionName.trim() || startSession.isPending} onClick={() => startSession.mutate({ householdId, memberId, name: sessionName })}>{t("warehouse.start", "Starten")}</Button></DialogFooter></DialogContent></Dialog>
    <BarcodeScannerDialog open={scannerOpen} onOpenChange={(open) => { if (!open) barcodeScope.cancel(); setScannerOpen(open); }} onDetected={(code) => scannedCount(code)} />
  </Card>;
}
