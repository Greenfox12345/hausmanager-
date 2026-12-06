import { warehouseLanguage } from "@/hooks/beta-integration.warehouse.lifecycle";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import JsBarcode from "jsbarcode";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Barcode, CalendarClock, Factory, PackageCheck, Printer, Truck, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse as invalidateAllWarehouse } from "@/hooks/beta-integration.warehouse.access";

type Props = { householdId: number; memberId: number; itemId: number; itemName: string };

const numberValue = (value: string | number | null | undefined, language: string) => Number(value ?? 0).toLocaleString(language, { maximumFractionDigits: 3 });

function printLabels(labels: Array<{ code: string; title: string }>, copies: number, title: string, language: string, direction: "ltr" | "rtl", register: (popup: Window) => void, stillCurrent: () => boolean) {
  if (!stillCurrent() || !Number.isInteger(copies) || copies < 1 || copies > 50) return false;
  const popup = window.open("", "warehouse-labels", "width=900,height=700");
  if (!popup) return false;
  register(popup);
  popup.opener = null;
  let rendered: string;
  try { rendered = labels.flatMap((label) => Array.from({ length: copies }, () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, label.code, { format: "CODE128", displayValue: true, fontSize: 12, height: 52, margin: 6, width: 1.6, lineColor: "#111827", background: "#ffffff" });
    return `<article class="label"><div class="name">${label.title.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char)}</div>${svg.outerHTML}</article>`;
  })).join(""); } catch { popup.close(); return false; }
  if (!stillCurrent()) { popup.close(); return false; }
  popup.onload = () => { if (stillCurrent()) popup.print(); else popup.close(); };
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="${language}" dir="${direction}"><head><title>${title.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!)}</title><style>@page{size:A4 portrait;margin:10mm}body{font-family:Arial,sans-serif;color:#111827}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:7mm}.label{border:1px dashed #9ca3af;padding:5mm;min-height:35mm;break-inside:avoid}.name{font-size:11pt;font-weight:700;margin-bottom:2mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}svg{max-width:100%;height:auto;direction:ltr}</style></head><body><main class="grid">${rendered}</main></body></html>`);
  popup.document.close();
  return true;
}

export function WarehouseAdvancedItemSection({ householdId, memberId, itemId, itemName }: Props) {
  const gate = useWarehouseAccess({ householdId, memberId, scope: String(itemId) });
  const { t, i18n } = useTranslation("inventory");
  const language = warehouseLanguage(i18n);
  const direction = i18n?.dir?.(language) === "rtl" ? "rtl" : "ltr";
  const labelWindow = useRef<Window | null>(null);
  const closeLabels = () => {
    const popup = labelWindow.current;
    labelWindow.current = null;
    if (popup) { popup.onload = null; popup.onafterprint = null; popup.close(); }
  };
  useEffect(() => closeLabels, [gate.enabled, gate.generation, gate.userId, householdId, memberId, itemId, language]);
  const utils = trpc.useUtils();
  const [lotOpen, setLotOpen] = useState(false);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [priceTarget, setPriceTarget] = useState<number | null>(null);
  const [consumeLotId, setConsumeLotId] = useState<number | null>(null);
  const [labelCopies, setLabelCopies] = useState("1");
  const [lotForm, setLotForm] = useState({ locationId: "", quantity: "", batchNumber: "", expiresAt: "", note: "", supplierItemId: "" });
  const [supplierForm, setSupplierForm] = useState({ name: "", email: "", phone: "", website: "" });
  const [linkForm, setLinkForm] = useState({ supplierId: "", supplierSku: "", productUrl: "", preferred: true });
  const [priceForm, setPriceForm] = useState({ price: "", currency: "EUR", note: "" });
  const [consumeQuantity, setConsumeQuantity] = useState("");

  useEffect(() => { setLotOpen(false); setSupplierOpen(false); setLinkOpen(false); setPriceTarget(null); setConsumeLotId(null); setLabelCopies("1"); setLotForm({ locationId: "", quantity: "", batchNumber: "", expiresAt: "", note: "", supplierItemId: "" }); setSupplierForm({ name: "", email: "", phone: "", website: "" }); setLinkForm({ supplierId: "", supplierSku: "", productUrl: "", preferred: true }); setPriceForm({ price: "", currency: "EUR", note: "" }); setConsumeQuantity(""); }, [gate.enabled, gate.generation, householdId, memberId, String(itemId)]);

  const { data: locations = [] } = trpc.warehouse.listLocations.useQuery({ householdId, memberId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: lots = [] } = trpc.warehouseAdvanced.listLots.useQuery({ householdId, memberId, itemId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: suppliers = [] } = trpc.warehouseAdvanced.listSuppliers.useQuery({ householdId, memberId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: supplierItems = [] } = trpc.warehouseAdvanced.listSupplierItems.useQuery({ householdId, memberId, itemId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const { data: barcodes = [] } = trpc.warehouse.listBarcodes.useQuery({ householdId, memberId, itemId }, { enabled: gate.enabled, trpc: { abortOnUnmount: true } });
  const activePriceTarget = useMemo(() => supplierItems.find((entry) => entry.id === priceTarget) ?? null, [priceTarget, supplierItems]);
  const { data: priceHistory = [] } = trpc.warehouseAdvanced.listSupplierPrices.useQuery({ householdId, memberId, supplierItemId: priceTarget ?? 0 }, { enabled: gate.enabled && priceTarget !== null, trpc: { abortOnUnmount: true } });

  const invalidate = async () => invalidateAllWarehouse(utils, gate);

  const receiveLot = useWarehouseMutation(trpc.warehouseAdvanced.receiveLot, gate, "operator", { onSuccess: async () => { setLotOpen(false); setLotForm({ locationId: "", quantity: "", batchNumber: "", expiresAt: "", note: "", supplierItemId: "" }); await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.lotReceived", "Charge eingelagert")); }, onError: (error) => toast.error(error.message) });
  const consumeLot = useWarehouseMutation(trpc.warehouseAdvanced.consumeLot, gate, "operator", { onSuccess: async () => { setConsumeLotId(null); setConsumeQuantity(""); await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.lotConsumed", "Chargenverbrauch gebucht")); }, onError: (error) => toast.error(error.message) });
  const createSupplier = useWarehouseMutation(trpc.warehouseAdvanced.createSupplier, gate, "manager", { onSuccess: async () => { setSupplierOpen(false); setSupplierForm({ name: "", email: "", phone: "", website: "" }); await utils.warehouseAdvanced.listSuppliers.invalidate({ householdId, memberId }); if (!gate.current()) return; toast.success(t("warehouse.supplierCreated", "Lieferant angelegt")); }, onError: (error) => toast.error(error.message) });
  const linkSupplier = useWarehouseMutation(trpc.warehouseAdvanced.linkSupplierItem, gate, "manager", { onSuccess: async () => { setLinkOpen(false); await invalidate(); if (!gate.current()) return; toast.success(t("warehouse.supplierLinked", "Lieferant zugeordnet")); }, onError: (error) => toast.error(error.message) });
  const addPrice = useWarehouseMutation(trpc.warehouseAdvanced.addSupplierPrice, gate, "operator", { onSuccess: async () => { setPriceForm({ price: "", currency: "EUR", note: "" }); if (priceTarget) await utils.warehouseAdvanced.listSupplierPrices.invalidate({ householdId, memberId, supplierItemId: priceTarget }); if (!gate.current()) return; toast.success(t("warehouse.priceSaved", "Preis gespeichert")); }, onError: (error) => toast.error(error.message) });

  const expirationBadge = (expiresAt: Date | string | null) => {
    if (!expiresAt) return null;
    const date = new Date(expiresAt);
    const remaining = Math.ceil((date.getTime() - Date.now()) / 86_400_000);
    if (!gate.enabled) return null;
  return <Badge variant={remaining <= 7 ? "destructive" : "secondary"}>{remaining < 0 ? t("warehouse.expired", "Abgelaufen") : t("warehouse.expiresIn", { count: remaining, defaultValue: "Ablauf in {{count}} Tagen" })}</Badge>;
  };

  if (!gate.enabled) return null;
  return <div className="space-y-6">
    <Card>
      <CardHeader className="pb-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-lg"><CalendarClock className="h-5 w-5 text-primary" />{t("warehouse.lots", "Chargen & Ablaufdaten")}</CardTitle><CardDescription>{t("warehouse.lotsDescription", "Chargen nach Lagerort verwalten und Verbrauch nachvollziehen.")}</CardDescription></div><Button disabled={!gate.can("operator")} size="sm" onClick={() => { if (gate.can("operator")) setLotOpen(true); }}><PackageCheck className="mr-2 h-4 w-4" />{t("warehouse.receiveLot", "Charge einlagern")}</Button></div></CardHeader>
      <CardContent className="space-y-2">{lots.length === 0 ? <p className="text-sm text-muted-foreground">{t("warehouse.noLots", "Für diesen Artikel sind noch keine Chargen angelegt.")}</p> : lots.map((lot) => <div key={lot.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div><div className="flex flex-wrap items-center gap-2 font-medium">{lot.batchNumber || t("warehouse.noBatchNumber", "Ohne Chargennummer")}{expirationBadge(lot.expiresAt)}</div><p className="text-sm text-muted-foreground">{lot.locationName}{lot.expiresAt ? ` · ${new Date(lot.expiresAt).toLocaleDateString(language)}` : ""}</p>{lot.note && <p className="text-xs text-muted-foreground">{lot.note}</p>}</div><div className="flex items-center gap-3"><span className="font-semibold">{numberValue(lot.quantity, language)} {lot.unitSymbol || lot.unitName || ""}</span><Button disabled={!gate.can("operator")} variant="outline" size="sm" onClick={() => { if (gate.can("operator")) setConsumeLotId(lot.id); }}>{t("warehouse.consumeLot", "Entnehmen")}</Button></div></div>)}</CardContent>
    </Card>

    <Card>
      <CardHeader className="pb-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-lg"><Truck className="h-5 w-5 text-primary" />{t("warehouse.suppliers", "Lieferanten & Preise")}</CardTitle><CardDescription>{t("warehouse.suppliersDescription", "Bezugsquellen und Preisentwicklung dieses Artikels dokumentieren.")}</CardDescription></div><div className="flex gap-2"><Button disabled={!gate.can("manager")} variant="outline" size="sm" onClick={() => { if (gate.can("manager")) setSupplierOpen(true); }}><Factory className="mr-2 h-4 w-4" />{t("warehouse.newSupplier", "Lieferant")}</Button><Button size="sm" onClick={() => { if (gate.can("manager")) setLinkOpen(true); }} disabled={!gate.can("manager") || suppliers.length === 0}>{t("warehouse.linkSupplier", "Zuordnen")}</Button></div></div></CardHeader>
      <CardContent className="space-y-2">{supplierItems.length === 0 ? <p className="text-sm text-muted-foreground">{t("warehouse.noSupplierLinks", "Noch keine Bezugsquelle zugeordnet.")}</p> : supplierItems.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div><div className="flex items-center gap-2 font-medium">{entry.supplierName}{entry.isPreferred && <Badge>{t("warehouse.preferred", "Bevorzugt")}</Badge>}</div><p className="text-sm text-muted-foreground">{entry.supplierSku || t("warehouse.noSupplierSku", "Keine Artikelnummer")}</p></div><Button variant="outline" size="sm" onClick={() => setPriceTarget(entry.id)}><WalletCards className="mr-2 h-4 w-4" />{t("warehouse.prices", "Preise")}</Button></div>)}</CardContent>
    </Card>

    <Card>
      <CardHeader className="pb-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-lg"><Barcode className="h-5 w-5 text-primary" />{t("warehouse.printLabels", "Barcode-Etiketten drucken")}</CardTitle><CardDescription>{t("warehouse.printLabelsDescription", "Vorhandene Codes als mehrere druckbare Etiketten ausgeben.")}</CardDescription></div><div className="flex items-center gap-2"><Input aria-label={t("warehouse.labelCopies", "Anzahl Etiketten je Code")} className="h-9 w-20" type="number" min="1" max="50" value={labelCopies} onChange={(event) => setLabelCopies(event.target.value)} /><Button size="sm" disabled={barcodes.length === 0} onClick={() => { if (!gate.current()) return; closeLabels(); const snapshot = { ...gate }; let ownPopup: Window | null = null; if (!printLabels(barcodes.map((barcode) => ({ code: barcode.code, title: itemName })), Number(labelCopies), t("warehouse.printTitle"), language, direction, popup => { ownPopup = popup; labelWindow.current = popup; }, () => gate.current(snapshot) && labelWindow.current === ownPopup)) toast.error(t("warehouse.printBlocked", "Druckansicht konnte nicht geöffnet werden.")); }}><Printer className="mr-2 h-4 w-4" />{t("warehouse.print", "Drucken")}</Button></div></div></CardHeader>
      <CardContent><p className="text-sm text-muted-foreground">{barcodes.length ? t("warehouse.labelCodesAvailable", { count: barcodes.length, defaultValue: "{{count}} Codes werden gedruckt." }) : t("warehouse.noBarcodes", "Für diesen Artikel ist noch kein Barcode hinterlegt.")}</p></CardContent>
    </Card>

    <Dialog open={lotOpen} onOpenChange={setLotOpen}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.receiveLot", "Charge einlagern")}</DialogTitle></DialogHeader><div className="grid gap-3 sm:grid-cols-2"><div><Label>{t("warehouse.location", "Lagerort")}</Label><Select value={lotForm.locationId} onValueChange={(value) => setLotForm((current) => ({ ...current, locationId: value }))}><SelectTrigger><SelectValue placeholder={t("warehouse.selectLocation", "Lagerort wählen")} /></SelectTrigger><SelectContent>{locations.map((location) => <SelectItem key={location.id} value={String(location.id)}>{location.name}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("warehouse.quantity", "Menge")}</Label><Input type="number" min="0.001" step="0.001" value={lotForm.quantity} onChange={(event) => setLotForm((current) => ({ ...current, quantity: event.target.value }))} /></div><div><Label>{t("warehouse.batchNumber", "Chargennummer")}</Label><Input value={lotForm.batchNumber} onChange={(event) => setLotForm((current) => ({ ...current, batchNumber: event.target.value }))} /></div><div><Label>{t("warehouse.expiresAt", "Ablaufdatum")}</Label><Input type="date" value={lotForm.expiresAt} onChange={(event) => setLotForm((current) => ({ ...current, expiresAt: event.target.value }))} /></div><div className="sm:col-span-2"><Label>{t("warehouse.supplier", "Lieferant")}</Label><Select value={lotForm.supplierItemId || "none"} onValueChange={(value) => setLotForm(current => ({ ...current, supplierItemId: value === "none" ? "" : value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{t("warehouse.notSet", "nicht festgelegt")}</SelectItem>{supplierItems.map(link => <SelectItem key={link.id} value={String(link.id)}>{link.supplierName}</SelectItem>)}</SelectContent></Select></div><div className="sm:col-span-2"><Label>{t("warehouse.note", "Notiz (optional)")}</Label><Input value={lotForm.note} onChange={(event) => setLotForm((current) => ({ ...current, note: event.target.value }))} /></div></div><DialogFooter><Button variant="outline" onClick={() => setLotOpen(false)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button disabled={!gate.can("operator") || !lotForm.locationId || (!Number.isFinite(Number(lotForm.quantity)) || Number(lotForm.quantity) <= 0) || receiveLot.isPending} onClick={() => receiveLot.mutate({ householdId, memberId, itemId, locationId: Number(lotForm.locationId), quantity: Number(lotForm.quantity), batchNumber: lotForm.batchNumber || undefined, expiresAt: lotForm.expiresAt ? new Date(lotForm.expiresAt) : undefined, note: lotForm.note || undefined, supplierItemId: lotForm.supplierItemId ? Number(lotForm.supplierItemId) : undefined })}>{t("warehouse.save", "Speichern")}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={supplierOpen} onOpenChange={setSupplierOpen}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.newSupplier", "Lieferant anlegen")}</DialogTitle></DialogHeader><div className="grid gap-3"><div><Label>{t("warehouse.supplierName", "Name")}</Label><Input value={supplierForm.name} onChange={(event) => setSupplierForm((current) => ({ ...current, name: event.target.value }))} /></div><div><Label>{t("warehouse.email", "E-Mail")}</Label><Input type="email" value={supplierForm.email} onChange={(event) => setSupplierForm((current) => ({ ...current, email: event.target.value }))} /></div><div><Label>{t("warehouse.phone", "Telefon")}</Label><Input value={supplierForm.phone} onChange={(event) => setSupplierForm((current) => ({ ...current, phone: event.target.value }))} /></div><div><Label>{t("warehouse.website", "Website")}</Label><Input value={supplierForm.website} onChange={(event) => setSupplierForm((current) => ({ ...current, website: event.target.value }))} /></div></div><DialogFooter><Button variant="outline" onClick={() => setSupplierOpen(false)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button disabled={!gate.can("manager") || !supplierForm.name.trim() || createSupplier.isPending} onClick={() => createSupplier.mutate({ householdId, memberId, ...supplierForm })}>{t("warehouse.save", "Speichern")}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={linkOpen} onOpenChange={setLinkOpen}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.linkSupplier", "Lieferant zuordnen")}</DialogTitle></DialogHeader><div className="grid gap-3"><div><Label>{t("warehouse.supplier", "Lieferant")}</Label><Select value={linkForm.supplierId} onValueChange={(value) => setLinkForm((current) => ({ ...current, supplierId: value }))}><SelectTrigger><SelectValue placeholder={t("warehouse.selectSupplier", "Lieferant wählen")} /></SelectTrigger><SelectContent>{suppliers.map((supplier) => <SelectItem key={supplier.id} value={String(supplier.id)}>{supplier.name}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("warehouse.supplierSku", "Artikelnummer")}</Label><Input value={linkForm.supplierSku} onChange={(event) => setLinkForm((current) => ({ ...current, supplierSku: event.target.value }))} /></div><div><Label>{t("warehouse.productUrl", "Produktlink")}</Label><Input value={linkForm.productUrl} onChange={(event) => setLinkForm((current) => ({ ...current, productUrl: event.target.value }))} /></div></div><DialogFooter><Button variant="outline" onClick={() => setLinkOpen(false)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button disabled={!gate.can("manager") || !linkForm.supplierId || linkSupplier.isPending} onClick={() => linkSupplier.mutate({ householdId, memberId, itemId, supplierId: Number(linkForm.supplierId), supplierSku: linkForm.supplierSku || undefined, productUrl: linkForm.productUrl || undefined, isPreferred: linkForm.preferred })}>{t("warehouse.save", "Speichern")}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={priceTarget !== null} onOpenChange={(open) => { if (!open) setPriceTarget(null); }}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.prices", "Preisverlauf")}{activePriceTarget ? ` · ${activePriceTarget.supplierName}` : ""}</DialogTitle></DialogHeader><div className="grid gap-3 sm:grid-cols-3"><div><Label>{t("warehouse.price", "Preis")}</Label><Input type="number" min="0.01" step="0.01" value={priceForm.price} onChange={(event) => setPriceForm((current) => ({ ...current, price: event.target.value }))} /></div><div><Label>{t("warehouse.currency", "Währung")}</Label><Input maxLength={3} value={priceForm.currency} onChange={(event) => setPriceForm((current) => ({ ...current, currency: event.target.value.toUpperCase() }))} /></div><div><Label>{t("warehouse.note", "Notiz")}</Label><Input value={priceForm.note} onChange={(event) => setPriceForm((current) => ({ ...current, note: event.target.value }))} /></div></div><div className="max-h-44 space-y-2 overflow-y-auto">{priceHistory.map((price) => <div key={price.id} className="flex justify-between rounded border p-2 text-sm"><span>{Number(price.price).toLocaleString(language, { minimumFractionDigits: 2 })} {price.currency}</span><span className="text-muted-foreground">{new Date(price.purchasedAt).toLocaleDateString(language)}</span></div>)}</div><DialogFooter><Button variant="outline" onClick={() => setPriceTarget(null)}>{t("warehouse.close", "Schließen")}</Button><Button disabled={!gate.can("operator") || !priceTarget || (!Number.isFinite(Number(priceForm.price)) || Number(priceForm.price) <= 0) || addPrice.isPending} onClick={() => { if (priceTarget) addPrice.mutate({ householdId, memberId, supplierItemId: priceTarget, price: Number(priceForm.price), currency: priceForm.currency, note: priceForm.note || undefined }); }}>{t("warehouse.savePrice", "Preis speichern")}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={consumeLotId !== null} onOpenChange={(open) => { if (!open) setConsumeLotId(null); }}><DialogContent><DialogHeader><DialogTitle>{t("warehouse.consumeLot", "Charge entnehmen")}</DialogTitle></DialogHeader><div><Label>{t("warehouse.quantity", "Menge")}</Label><Input type="number" min="0.001" step="0.001" value={consumeQuantity} onChange={(event) => setConsumeQuantity(event.target.value)} /></div><DialogFooter><Button variant="outline" onClick={() => setConsumeLotId(null)}>{t("warehouse.cancel", "Abbrechen")}</Button><Button disabled={!gate.can("operator") || !consumeLotId || (!Number.isFinite(Number(consumeQuantity)) || Number(consumeQuantity) <= 0) || consumeLot.isPending} onClick={() => { if (consumeLotId) consumeLot.mutate({ householdId, memberId, lotId: consumeLotId, quantity: Number(consumeQuantity) }); }}>{t("warehouse.book", "Buchen")}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
