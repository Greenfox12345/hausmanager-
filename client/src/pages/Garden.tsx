import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import AppLayout from "@/components/AppLayout";
import PageHeader from "@/components/PageHeader";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import GardenBedCanvas from "@/components/GardenBedCanvas";
import PlantEncyclopedia from "@/components/PlantEncyclopedia";
import { toast } from "sonner";
import { CalendarDays, Flower2, Leaf, MapPin, Plus, Sprout, Trees, Warehouse } from "lucide-react";

import { useBetaAccess } from "@/hooks/useBetaAccess";
import { gardenUtilities, useGardenMutation, useGardenSession } from "@/hooks/beta-integration.garden.session";

type BedType = "ground" | "raised" | "hugelkultur" | "permaculture";

const bedVisuals: Record<BedType, { icon: typeof Sprout; accent: string }> = {
  ground: { icon: Sprout, accent: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  raised: { icon: Warehouse, accent: "border-amber-200 bg-amber-50 text-amber-800" },
  hugelkultur: { icon: Trees, accent: "border-orange-200 bg-orange-50 text-orange-800" },
  permaculture: { icon: Leaf, accent: "border-lime-200 bg-lime-50 text-lime-800" },
};

export default function Garden() {
  const { t } = useTranslation("common");
  const access = useBetaAccess();
  if (!access.enabled) return <AppLayout><p role="status">{t(access.loading ? "beta.loading" : "beta.accessRequired")}</p></AppLayout>;
  return <GardenContent key={`${access.generation}:${access.userId}:${access.householdId}:${access.memberId}`} />;
}

function GardenContent() {
  const { t, i18n } = useTranslation(["garden", "common"]);
  const session = useGardenSession();
  const householdId = session.householdId ?? 0;
  const memberId = session.memberId ?? 0;
  const utils = gardenUtilities(trpc.useUtils(), session);
  const enabled = session.enabled;

  const [bedDialogOpen, setBedDialogOpen] = useState(false);
  const [plantDialogOpen, setPlantDialogOpen] = useState(false);
  const [plantingDialogOpen, setPlantingDialogOpen] = useState(false);
  const [careDialogOpen, setCareDialogOpen] = useState(false);
  const [gardenTab, setGardenTab] = useState<"beds" | "encyclopedia">("beds");
  const [selectedBedId, setSelectedBedId] = useState<number | null>(null);
  const [editingBedId, setEditingBedId] = useState<number | null>(null);
  const [bedTypeFilter, setBedTypeFilter] = useState<BedType | "all">("all");
  const [sunFilter, setSunFilter] = useState<"all" | "full_sun" | "partial_sun" | "shade">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("active");
  const [locationFilter, setLocationFilter] = useState("");
  const [seasonMonth, setSeasonMonth] = useState(new Date().getMonth() + 1);
  const [bedForm, setBedForm] = useState({ name: "", bedType: "ground" as BedType, lengthCm: "", widthCm: "", heightCm: "", sunExposure: "partial_sun" as "full_sun" | "partial_sun" | "shade", locationDescription: "", soilDescription: "", permacultureNotes: "" });
  const [plantForm, setPlantForm] = useState({ name: "", plantType: "vegetable" as "vegetable" | "herb" | "flower" | "fruit" | "green_manure" | "other", minimumAreaCm2: "", careNotes: "" });
  const [plantingForm, setPlantingForm] = useState({ plantId: "", footprintKind: "plant" as "plant" | "area" | "field", rowSpacingCm: "", lengthSpacingCm: "", harvestStartDays: "", harvestEndDays: "", notes: "" });
  const [careForm, setCareForm] = useState({ taskType: "observe" as "sow" | "plant" | "water" | "mulch" | "fertilize" | "weed" | "harvest" | "observe", title: "", dueDate: "", notes: "" });

  useEffect(() => {
    if (!session.allowed()) return;
    if (window.location.hash === "#neues-beet") {
      setEditingBedId(null);
      setBedForm({ name: "", bedType: "ground", lengthCm: "", widthCm: "", heightCm: "", sunExposure: "partial_sun", locationDescription: "", soilDescription: "", permacultureNotes: "" });
      setBedDialogOpen(true);
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    const bedMatch = window.location.hash.match(/^#beet-(\d+)$/);
    if (bedMatch) {
      setSelectedBedId(Number(bedMatch[1]));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const { data: overview, isLoading } = trpc.garden.overview.useQuery({ householdId, memberId, includeArchived: statusFilter !== "active" }, { enabled, trpc: { abortOnUnmount: true } });
  const { data: plants = [] } = trpc.garden.listPlants.useQuery({ householdId, memberId }, { enabled, trpc: { abortOnUnmount: true } });
  const { data: selectedPlan } = trpc.garden.bedPlan.useQuery({ householdId, memberId, bedId: selectedBedId ?? 0 }, { enabled: enabled && selectedBedId !== null, trpc: { abortOnUnmount: true } });
  const { data: seasonalPlan } = trpc.garden.seasonalPlan.useQuery({ householdId, memberId, month: seasonMonth }, { enabled, trpc: { abortOnUnmount: true } });
  const beds = overview?.beds ?? [];

  const seedStarter = useGardenMutation(trpc.garden.seedStarterPlants, session, { onSuccess: async () => { await utils.garden.listPlants.invalidate(); if (!session.allowed()) return; toast.success(t("garden:toasts.starterSeeded")); } });
  const createBed = useGardenMutation(trpc.garden.createBed, session, { onSuccess: async ({ id }) => { await utils.garden.overview.invalidate(); if (!session.allowed()) return; setSelectedBedId(id); setBedDialogOpen(false); setBedForm({ name: "", bedType: "ground", lengthCm: "", widthCm: "", heightCm: "", sunExposure: "partial_sun", locationDescription: "", soilDescription: "", permacultureNotes: "" }); toast.success(t("garden:toasts.bedCreated")); } });
  const updateBed = useGardenMutation(trpc.garden.updateBed, session, { onSuccess: async () => { await utils.garden.overview.invalidate(); await utils.garden.bedPlan.invalidate(); if (!session.allowed()) return; setBedDialogOpen(false); setEditingBedId(null); toast.success(t("garden:toasts.bedUpdated")); } });
  const createPlant = useGardenMutation(trpc.garden.createPlant, session, { onSuccess: async () => { await utils.garden.listPlants.invalidate(); if (!session.allowed()) return; setPlantDialogOpen(false); setPlantForm({ name: "", plantType: "vegetable", minimumAreaCm2: "", careNotes: "" }); toast.success(t("garden:toasts.plantCreated")); } });
  const addPlanting = useGardenMutation(trpc.garden.addPlanting, session, { onSuccess: async () => { await utils.garden.bedPlan.invalidate(); await utils.garden.overview.invalidate(); if (!session.allowed()) return; setPlantingDialogOpen(false); setPlantingForm({ plantId: "", footprintKind: "plant", rowSpacingCm: "", lengthSpacingCm: "", harvestStartDays: "", harvestEndDays: "", notes: "" }); toast.success(t("garden:toasts.plantingAdded")); } });
  const updatePlanting = useGardenMutation(trpc.garden.updatePlanting, session, { onSuccess: async () => { await utils.garden.bedPlan.invalidate(); await utils.garden.overview.invalidate(); } });
  const deletePlanting = useGardenMutation(trpc.garden.deletePlanting, session, { onSuccess: async () => { await utils.garden.bedPlan.invalidate(); await utils.garden.overview.invalidate(); if (!session.allowed()) return; toast.success(t("garden:toasts.plantingDeleted")); } });
  const addCare = useGardenMutation(trpc.garden.addCareTask, session, { onSuccess: async () => { await utils.garden.overview.invalidate(); if (!session.allowed()) return; setCareDialogOpen(false); setCareForm({ taskType: "observe", title: "", dueDate: "", notes: "" }); toast.success(t("garden:toasts.careAdded")); } });
  const completeCare = useGardenMutation(trpc.garden.completeCareTask, session, { onSuccess: () => utils.garden.overview.invalidate() });

  const locale = i18n.language.startsWith("de") ? "de-DE" : i18n.language;
  const selectedBed = useMemo(() => beds.find((bed) => bed.id === selectedBedId), [beds, selectedBedId]);
  const filteredBeds = useMemo(() => beds.filter((bed) => (bedTypeFilter === "all" || bed.bedType === bedTypeFilter) && (sunFilter === "all" || bed.sunExposure === sunFilter) && (statusFilter === "all" || (statusFilter === "archived" ? bed.isArchived : !bed.isArchived)) && (!locationFilter.trim() || (bed.locationDescription ?? "").toLocaleLowerCase(locale).includes(locationFilter.trim().toLocaleLowerCase(locale)))), [beds, bedTypeFilter, sunFilter, statusFilter, locationFilter, locale]);
  const asNumber = (value: string) => value.trim() ? Number(value) : undefined;
  const rootPlants = useMemo(() => plants.filter((plant) => !plant.parentPlantId), [plants]);
  const median = (values: Array<number | null | undefined>) => {
    const sorted = values.filter((value): value is number => typeof value === "number").sort((a, b) => a - b);
    if (!sorted.length) return undefined;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
  };
  const selectPlantForPlanting = (plantId: string) => {
    const selected = plants.find((plant) => plant.id === Number(plantId));
    const variants = selected ? plants.filter((plant) => plant.parentPlantId === selected.id) : [];
    const harvestStartDays = selected?.maturityStartDays ?? median(variants.map((variant) => variant.maturityStartDays));
    const harvestEndDays = selected?.maturityEndDays ?? median(variants.map((variant) => variant.maturityEndDays));
    setPlantingForm({ ...plantingForm, plantId, harvestStartDays: harvestStartDays === undefined ? "" : String(harvestStartDays), harvestEndDays: harvestEndDays === undefined ? "" : String(harvestEndDays) });
  };

  useEffect(() => {
    if (!plantingForm.plantId) return;
    const selected = plants.find((plant) => plant.id === Number(plantingForm.plantId));
    const variants = selected ? plants.filter((plant) => plant.parentPlantId === selected.id) : [];
    const harvestStartDays = selected?.maturityStartDays ?? median(variants.map((variant) => variant.maturityStartDays));
    const harvestEndDays = selected?.maturityEndDays ?? median(variants.map((variant) => variant.maturityEndDays));
    setPlantingForm((current) => ({ ...current, harvestStartDays: harvestStartDays === undefined ? "" : String(harvestStartDays), harvestEndDays: harvestEndDays === undefined ? "" : String(harvestEndDays) }));
  }, [plants, plantingForm.plantId]);

  const resetBedForm = () => setBedForm({ name: "", bedType: "ground", lengthCm: "", widthCm: "", heightCm: "", sunExposure: "partial_sun", locationDescription: "", soilDescription: "", permacultureNotes: "" });
  const openPlantingForBed = () => {
    if (!session.allowed()) return;
    setPlantingForm({ plantId: "", footprintKind: "plant", rowSpacingCm: "", lengthSpacingCm: "", harvestStartDays: "", harvestEndDays: "", notes: "" });
    setPlantingDialogOpen(true);
  };
  const submitBed = () => editingBedId ? updateBed.mutate({ householdId, memberId, bedId: editingBedId, name: bedForm.name, bedType: bedForm.bedType, lengthCm: asNumber(bedForm.lengthCm) ?? null, widthCm: asNumber(bedForm.widthCm) ?? null, heightCm: asNumber(bedForm.heightCm) ?? null, sunExposure: bedForm.sunExposure, locationDescription: bedForm.locationDescription || null, soilDescription: bedForm.soilDescription || null, permacultureNotes: bedForm.permacultureNotes || null }) : createBed.mutate({ householdId, memberId, name: bedForm.name, bedType: bedForm.bedType, lengthCm: asNumber(bedForm.lengthCm), widthCm: asNumber(bedForm.widthCm), heightCm: asNumber(bedForm.heightCm), sunExposure: bedForm.sunExposure, locationDescription: bedForm.locationDescription || undefined, soilDescription: bedForm.soilDescription || undefined, permacultureNotes: bedForm.permacultureNotes || undefined });
  const submitPlant = () => createPlant.mutate({ householdId, memberId, name: plantForm.name, plantType: plantForm.plantType, minimumAreaCm2: asNumber(plantForm.minimumAreaCm2), careNotes: plantForm.careNotes || undefined });
  const submitPlanting = () => selectedBedId && addPlanting.mutate({ householdId, memberId, bedId: selectedBedId, plantId: Number(plantingForm.plantId), positionX: 0, positionY: 0, footprintKind: plantingForm.footprintKind, rowSpacingCm: plantingForm.footprintKind === "field" ? asNumber(plantingForm.rowSpacingCm) : undefined, lengthSpacingCm: plantingForm.footprintKind === "field" ? asNumber(plantingForm.lengthSpacingCm) : undefined, harvestStartDays: asNumber(plantingForm.harvestStartDays), harvestEndDays: asNumber(plantingForm.harvestEndDays), notes: plantingForm.notes || undefined });

  if (!enabled) return null;
  return (
    <AppLayout>
      <div className="space-y-6 pb-24">
        <div><PageHeader title={t("garden:title")} icon={Sprout} iconColor="text-emerald-700" iconBg="bg-emerald-100" /><p className="-mt-4 mb-6 text-sm text-muted-foreground">{t("garden:subtitle")}</p></div>

        <Card className="overflow-hidden border-emerald-200 bg-gradient-to-r from-emerald-50 via-lime-50 to-amber-50">
          <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3"><div className="rounded-xl bg-emerald-600 p-2.5 text-white"><Leaf className="h-6 w-6" /></div><div><p className="font-semibold text-emerald-950">{t("garden:permaculture.title")}</p><p className="max-w-2xl text-sm text-emerald-900/80">{t("garden:permaculture.description")}</p></div></div>
            <Button variant="outline" className="border-emerald-300 bg-white" onClick={() => seedStarter.mutate({ householdId, memberId })} disabled={!enabled || seedStarter.isPending}><Sprout className="mr-2 h-4 w-4" />{t("garden:actions.seedStarter")}</Button>
          </CardContent>
        </Card>

        <Tabs value={gardenTab} onValueChange={(value) => setGardenTab(value as "beds" | "encyclopedia")} className="gap-5">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="beds" className="flex-1 sm:flex-none">{t("garden:beds.title")}</TabsTrigger>
            <TabsTrigger value="encyclopedia" className="flex-1 sm:flex-none">{t("garden:encyclopedia.title")}</TabsTrigger>
          </TabsList>
          <TabsContent value="beds" className="space-y-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div><h2 className="text-xl font-bold">{t("garden:beds.title")}</h2><p className="text-sm text-muted-foreground">{t("garden:beds.description")}</p></div>
              <Button onClick={() => { setEditingBedId(null); resetBedForm(); setBedDialogOpen(true); }}><Plus className="mr-2 h-4 w-4" />{t("garden:actions.newBed")}</Button>
            </div>

        <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 md:grid-cols-4"><Input aria-label={t("garden:filters.location")} value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)} placeholder={t("garden:filters.location")} /><Select value={bedTypeFilter} onValueChange={(value) => setBedTypeFilter(value as BedType | "all")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("garden:filters.allTypes")}</SelectItem>{(["ground", "raised", "hugelkultur", "permaculture"] as BedType[]).map((type) => <SelectItem value={type} key={type}>{t(`garden:types.${type}`)}</SelectItem>)}</SelectContent></Select><Select value={sunFilter} onValueChange={(value) => setSunFilter(value as typeof sunFilter)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("garden:filters.allSun")}</SelectItem>{(["full_sun", "partial_sun", "shade"] as const).map((value) => <SelectItem value={value} key={value}>{t(`garden:sun.${value}`)}</SelectItem>)}</SelectContent></Select><Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">{t("garden:filters.active")}</SelectItem><SelectItem value="archived">{t("garden:filters.archived")}</SelectItem><SelectItem value="all">{t("garden:filters.allStatus")}</SelectItem></SelectContent></Select></div>

        {isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-40 animate-pulse rounded-xl bg-muted" />)}</div> : beds.length === 0 ? <Card><CardContent className="flex flex-col items-center gap-3 py-14 text-center"><Sprout className="h-10 w-10 text-emerald-600" /><h3 className="font-semibold">{t("garden:empty.title")}</h3><p className="max-w-md text-sm text-muted-foreground">{t("garden:empty.description")}</p><Button onClick={() => { setEditingBedId(null); resetBedForm(); setBedDialogOpen(true); }}>{t("garden:actions.newBed")}</Button></CardContent></Card> : filteredBeds.length === 0 ? <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{t("garden:filters.empty")}</CardContent></Card> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{filteredBeds.map((bed) => { const visual = bedVisuals[bed.bedType as BedType]; const Icon = visual.icon; return <button type="button" onClick={() => setSelectedBedId(bed.id)} key={bed.id} className={`rounded-xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${selectedBedId === bed.id ? "ring-2 ring-emerald-500" : ""} ${visual.accent} ${bed.isArchived ? "opacity-60" : ""}`}><div className="flex items-start justify-between"><Icon className="h-6 w-6" /><Badge variant="secondary">{bed.isArchived ? t("garden:filters.archived") : t(`garden:types.${bed.bedType}`)}</Badge></div><p className="mt-4 font-semibold">{bed.name}</p>{bed.locationDescription && <p className="mt-1 flex items-center gap-1 text-xs opacity-80"><MapPin className="h-3 w-3" />{bed.locationDescription}</p>}<div className="mt-4 flex gap-3 text-xs opacity-80"><span>{bed.lengthCm && bed.widthCm ? `${bed.lengthCm} × ${bed.widthCm} cm` : t("garden:beds.noDimensions")}</span><span>{t("garden:beds.plantings", { count: bed.plantingCount })}</span></div></button>; })}</div>}

        {selectedBed && <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
          <Card className="border-emerald-200"><CardHeader className="flex-row items-start justify-between gap-4"><div><CardTitle>{selectedBed.name}</CardTitle><CardDescription>{t(`garden:types.${selectedBed.bedType}`)} · {t(`garden:sun.${selectedBed.sunExposure}`)}</CardDescription></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setEditingBedId(selectedBed.id); setBedForm({ name: selectedBed.name, bedType: selectedBed.bedType as BedType, lengthCm: selectedBed.lengthCm ? String(selectedBed.lengthCm) : "", widthCm: selectedBed.widthCm ? String(selectedBed.widthCm) : "", heightCm: selectedBed.heightCm ? String(selectedBed.heightCm) : "", sunExposure: selectedBed.sunExposure as typeof bedForm.sunExposure, locationDescription: selectedBed.locationDescription ?? "", soilDescription: selectedBed.soilDescription ?? "", permacultureNotes: selectedBed.permacultureNotes ?? "" }); setBedDialogOpen(true); }}>{t("garden:actions.editBed")}</Button><Button variant="outline" onClick={() => updateBed.mutate({ householdId, memberId, bedId: selectedBed.id, isArchived: !selectedBed.isArchived })}>{selectedBed.isArchived ? t("garden:actions.restoreBed") : t("garden:actions.archiveBed")}</Button></div></CardHeader><CardContent className="space-y-5">
            {selectedBed.permacultureNotes && <div className="rounded-lg border border-lime-200 bg-lime-50 p-3 text-sm text-lime-950"><p className="font-medium">{t("garden:permaculture.notes")}</p><p className="mt-1">{selectedBed.permacultureNotes}</p></div>}
            <div><h3 className="mb-3 font-semibold">{t("garden:plan.title")}</h3>{(selectedPlan?.plantings?.length ?? 0) === 0 ? <div className="space-y-3"><p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">{t("garden:plan.empty")}</p><Button className="w-full" onClick={openPlantingForBed} disabled={!plants.length || selectedBed.isArchived}><Plus className="mr-2 h-4 w-4" />{t("garden:actions.addPlanting")}</Button></div> : <div className="space-y-4"><GardenBedCanvas lengthCm={selectedBed.lengthCm} widthCm={selectedBed.widthCm} plantings={selectedPlan?.plantings ?? []} companionHints={selectedPlan?.hints ?? []} labels={{ title: t("garden:plan.canvasTitle"), noDimensions: t("garden:plan.noDimensions"), planned: t("garden:status.planned"), planted: t("garden:status.planted"), area: t("garden:plan.area"), coordinates: t("garden:plan.coordinates"), minimumArea: t("garden:plan.minimumArea"), harvest: t("garden:plan.harvest"), addPlanting: t("garden:actions.addPlanting"), fixedPosition: t("garden:plan.fixedPosition"), resizeHandle: t("garden:plan.resizeHandle"), quantity: t("garden:form.quantity"), plannedFor: t("garden:form.plannedDate"), plantedAt: t("garden:form.plantedDate"), firstHarvestDays: t("garden:form.firstHarvestDays"), lastHarvestDays: t("garden:form.lastHarvestDays"), notes: t("garden:form.notes"), confirmRevertTitle: t("garden:plan.confirmRevertTitle"), confirmRevertDescription: t("garden:plan.confirmRevertDescription"), confirmRevert: t("garden:plan.confirmRevert"), confirmDeleteTitle: t("garden:plan.confirmDeleteTitle"), confirmDeleteDescription: t("garden:plan.confirmDeleteDescription"), confirmDelete: t("garden:plan.confirmDelete") }} formatDate={(date) => new Date(date).toLocaleDateString(locale)} onUpdate={(plantingId, values) => updatePlanting.mutate({ householdId, memberId, plantingId, ...values })} onDelete={(plantingId) => deletePlanting.mutate({ householdId, memberId, plantingId })} onAddPlanting={openPlantingForBed} onStatusChange={(plantingId, status) => updatePlanting.mutate({ householdId, memberId, plantingId, status, ...(status === "planted" ? { plantedAt: new Date() } : {}) })} /></div>}</div>
            <div><h3 className="mb-3 font-semibold">{t("garden:companion.title")}</h3>{(selectedPlan?.hints?.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">{t("garden:companion.none")}</p> : <div className="space-y-2">{selectedPlan?.hints.map((hint) => <div className={`rounded-lg border p-3 text-sm ${hint.relation === "avoid" ? "border-rose-200 bg-rose-50" : hint.relation === "beneficial" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`} key={hint.id}><Badge className={hint.relation === "avoid" ? "border-rose-700 bg-rose-600 text-white" : hint.relation === "beneficial" ? "border-emerald-700 bg-emerald-600 text-white" : "border-slate-400 bg-slate-200 text-slate-900"}>{t(`garden:companion.${hint.relation}`)}</Badge><p className="mt-1 font-medium">{hint.sourceName}</p>{hint.note && <p className="mt-1 text-muted-foreground">{hint.note}</p>}</div>)}</div>}</div>
          </CardContent></Card>
          <Card><CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-emerald-600" />{t("garden:care.title")}</CardTitle><CardDescription>{t("garden:care.description")}</CardDescription></div><Button size="sm" variant="outline" onClick={() => setCareDialogOpen(true)}><Plus className="mr-1 h-4 w-4" />{t("garden:care.add")}</Button></div></CardHeader><CardContent className="space-y-2">{(overview?.careTasks ?? []).length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{t("garden:care.empty")}</p> : overview?.careTasks.map((task) => <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3" key={task.id}><Checkbox checked={task.isCompleted} onCheckedChange={(checked) => completeCare.mutate({ householdId, memberId, taskId: task.id, isCompleted: Boolean(checked) })} /><span className="min-w-0"><span className="block text-sm font-medium">{task.title}</span><span className="block text-xs text-muted-foreground">{task.bedName ?? t("garden:care.general")}{task.dueDate ? ` · ${new Date(task.dueDate).toLocaleDateString(locale)}` : ""}</span></span></label>)}</CardContent></Card>
        </div>}

          </TabsContent>

          <TabsContent value="encyclopedia" className="space-y-6">
            <div className="flex justify-end"><Button variant="outline" onClick={() => setPlantDialogOpen(true)}><Flower2 className="mr-2 h-4 w-4" />{t("garden:actions.newPlant")}</Button></div>
            <PlantEncyclopedia householdId={householdId} memberId={memberId} enabled={enabled} plants={plants} />

            <Card><CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>{t("garden:season.title")}</CardTitle><CardDescription>{t("garden:season.description")}</CardDescription></div><Select value={String(seasonMonth)} onValueChange={(value) => setSeasonMonth(Number(value))}><SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 12 }, (_, index) => index + 1).map((month) => <SelectItem value={String(month)} key={month}>{new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(2026, month - 1, 1))}</SelectItem>)}</SelectContent></Select></div></CardHeader><CardContent>{(seasonalPlan?.actions?.length ?? 0) === 0 ? <p className="py-4 text-sm text-muted-foreground">{t("garden:season.empty")}</p> : <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{seasonalPlan?.actions.map((action) => <div className="rounded-lg border p-3" key={`${action.type}-${action.plantId}`}><Badge variant="outline">{t(`garden:careTypes.${action.type}`)}</Badge><p className="mt-2 text-sm font-medium">{action.plantName}</p>{action.note && <p className="mt-1 text-xs text-muted-foreground">{action.note}</p>}</div>)}</div>}</CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={bedDialogOpen} onOpenChange={setBedDialogOpen}><DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto"><DialogHeader><DialogTitle>{editingBedId ? t("garden:dialogs.bed.editTitle") : t("garden:dialogs.bed.title")}</DialogTitle><DialogDescription>{t("garden:dialogs.bed.description")}</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><Label>{t("garden:form.name")}</Label><Input value={bedForm.name} onChange={(event) => setBedForm({ ...bedForm, name: event.target.value })} /></div><div><Label>{t("garden:form.type")}</Label><Select value={bedForm.bedType} onValueChange={(value) => setBedForm({ ...bedForm, bedType: value as BedType })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(["ground", "raised", "hugelkultur", "permaculture"] as BedType[]).map((type) => <SelectItem key={type} value={type}>{t(`garden:types.${type}`)}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("garden:form.sun")}</Label><Select value={bedForm.sunExposure} onValueChange={(value) => setBedForm({ ...bedForm, sunExposure: value as typeof bedForm.sunExposure })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(["full_sun", "partial_sun", "shade"] as const).map((exposure) => <SelectItem key={exposure} value={exposure}>{t(`garden:sun.${exposure}`)}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("garden:form.length")}</Label><Input inputMode="numeric" value={bedForm.lengthCm} onChange={(event) => setBedForm({ ...bedForm, lengthCm: event.target.value })} /></div><div><Label>{t("garden:form.width")}</Label><Input inputMode="numeric" value={bedForm.widthCm} onChange={(event) => setBedForm({ ...bedForm, widthCm: event.target.value })} /></div><div><Label>{t("garden:form.height")}</Label><Input inputMode="numeric" value={bedForm.heightCm} onChange={(event) => setBedForm({ ...bedForm, heightCm: event.target.value })} /></div><div><Label>{t("garden:form.location")}</Label><Input value={bedForm.locationDescription} onChange={(event) => setBedForm({ ...bedForm, locationDescription: event.target.value })} /></div><div className="sm:col-span-2"><Label>{t("garden:form.soil")}</Label><Textarea value={bedForm.soilDescription} onChange={(event) => setBedForm({ ...bedForm, soilDescription: event.target.value })} /></div><div className="sm:col-span-2"><Label>{t("garden:form.permaculture")}</Label><Textarea value={bedForm.permacultureNotes} onChange={(event) => setBedForm({ ...bedForm, permacultureNotes: event.target.value })} /></div></div><DialogFooter><Button variant="outline" onClick={() => { setBedDialogOpen(false); setEditingBedId(null); }}>{t("common:actions.cancel")}</Button><Button disabled={!bedForm.name.trim() || createBed.isPending || updateBed.isPending} onClick={submitBed}>{editingBedId ? t("common:actions.save") : t("common:actions.create")}</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={plantDialogOpen} onOpenChange={setPlantDialogOpen}><DialogContent><DialogHeader><DialogTitle>{t("garden:dialogs.plant.title")}</DialogTitle></DialogHeader><div className="space-y-4"><div><Label>{t("garden:form.name")}</Label><Input value={plantForm.name} onChange={(event) => setPlantForm({ ...plantForm, name: event.target.value })} /></div><div><Label>{t("garden:form.plantType")}</Label><Select value={plantForm.plantType} onValueChange={(value) => setPlantForm({ ...plantForm, plantType: value as typeof plantForm.plantType })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(["vegetable", "herb", "flower", "fruit", "green_manure", "other"] as const).map((type) => <SelectItem key={type} value={type}>{t(`garden:plantTypes.${type}`)}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("garden:encyclopedia.minimumArea")}</Label><Input inputMode="numeric" value={plantForm.minimumAreaCm2} onChange={(event) => setPlantForm({ ...plantForm, minimumAreaCm2: event.target.value })} /></div><div><Label>{t("garden:form.careNotes")}</Label><Textarea value={plantForm.careNotes} onChange={(event) => setPlantForm({ ...plantForm, careNotes: event.target.value })} /></div></div><DialogFooter><Button variant="outline" onClick={() => setPlantDialogOpen(false)}>{t("common:actions.cancel")}</Button><Button disabled={!plantForm.name.trim() || createPlant.isPending} onClick={submitPlant}>{t("common:actions.create")}</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={plantingDialogOpen} onOpenChange={setPlantingDialogOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("garden:dialogs.planting.title")}</DialogTitle>
            <DialogDescription>{t("garden:dialogs.planting.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("garden:form.plant")}</Label>
              <Select value={plantingForm.plantId} onValueChange={selectPlantForPlanting}>
                <SelectTrigger><SelectValue placeholder={t("garden:form.choosePlant")} /></SelectTrigger>
                <SelectContent>{plants.map((plant) => <SelectItem key={plant.id} value={String(plant.id)}>{plant.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("garden:form.footprintKind")}</Label>
              <Select value={plantingForm.footprintKind} onValueChange={(value) => setPlantingForm({ ...plantingForm, footprintKind: value as typeof plantingForm.footprintKind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="plant">{t("garden:form.singlePlant")}</SelectItem>
                  <SelectItem value="area">{t("garden:form.herbArea")}</SelectItem>
                  <SelectItem value="field">{t("garden:form.fieldSection")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {plantingForm.footprintKind === "field" && <div className="grid gap-3 rounded-lg border border-teal-200 bg-teal-50/70 p-3 sm:grid-cols-2">
              <div><Label>{t("garden:form.rowSpacing")}</Label><Input inputMode="numeric" value={plantingForm.rowSpacingCm} onChange={(event) => setPlantingForm({ ...plantingForm, rowSpacingCm: event.target.value })} /></div>
              <div><Label>{t("garden:form.lengthSpacing")}</Label><Input inputMode="numeric" value={plantingForm.lengthSpacingCm} onChange={(event) => setPlantingForm({ ...plantingForm, lengthSpacingCm: event.target.value })} /></div>
            </div>}
            <div className="space-y-3">
              <div><Label>{t("garden:form.firstHarvestDays")}</Label><Input inputMode="numeric" value={plantingForm.harvestStartDays} onChange={(event) => setPlantingForm({ ...plantingForm, harvestStartDays: event.target.value })} /></div>
              <div><Label>{t("garden:form.lastHarvestDays")}</Label><Input inputMode="numeric" value={plantingForm.harvestEndDays} onChange={(event) => setPlantingForm({ ...plantingForm, harvestEndDays: event.target.value })} /></div>
            </div>
            <div><Label>{t("garden:form.notes")}</Label><Textarea value={plantingForm.notes} onChange={(event) => setPlantingForm({ ...plantingForm, notes: event.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlantingDialogOpen(false)}>{t("common:actions.cancel")}</Button>
            <Button disabled={!plantingForm.plantId || (plantingForm.footprintKind === "field" && (!asNumber(plantingForm.rowSpacingCm) || !asNumber(plantingForm.lengthSpacingCm))) || addPlanting.isPending} onClick={submitPlanting}>{t("garden:actions.addPlanting")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={careDialogOpen} onOpenChange={setCareDialogOpen}><DialogContent><DialogHeader><DialogTitle>{t("garden:care.dialogTitle")}</DialogTitle><DialogDescription>{selectedBed?.name}</DialogDescription></DialogHeader><div className="space-y-4"><div><Label>{t("garden:care.taskType")}</Label><Select value={careForm.taskType} onValueChange={(value) => setCareForm({ ...careForm, taskType: value as typeof careForm.taskType })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(["sow", "plant", "water", "mulch", "fertilize", "weed", "harvest", "observe"] as const).map((type) => <SelectItem value={type} key={type}>{t(`garden:careTypes.${type}`)}</SelectItem>)}</SelectContent></Select></div><div><Label>{t("garden:care.taskTitle")}</Label><Input value={careForm.title} onChange={(event) => setCareForm({ ...careForm, title: event.target.value })} /></div><div><Label>{t("garden:care.due")}</Label><Input type="date" value={careForm.dueDate} onChange={(event) => setCareForm({ ...careForm, dueDate: event.target.value })} /></div><div><Label>{t("garden:form.notes")}</Label><Textarea value={careForm.notes} onChange={(event) => setCareForm({ ...careForm, notes: event.target.value })} /></div></div><DialogFooter><Button variant="outline" onClick={() => setCareDialogOpen(false)}>{t("common:actions.cancel")}</Button><Button disabled={!careForm.title.trim() || addCare.isPending || !selectedBedId} onClick={() => selectedBedId && addCare.mutate({ householdId, memberId, bedId: selectedBedId, taskType: careForm.taskType, title: careForm.title, dueDate: careForm.dueDate ? new Date(careForm.dueDate) : undefined, notes: careForm.notes || undefined })}>{t("common:actions.create")}</Button></DialogFooter></DialogContent></Dialog>
    </AppLayout>
  );
}
