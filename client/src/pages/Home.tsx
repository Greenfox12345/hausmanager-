import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useUserAuth } from "@/contexts/UserAuthContext";
import AppLayout from "@/components/AppLayout";
import { ShoppingBag, CheckSquare, FolderKanban, History, Users, Building2, ChevronRight, Calendar, Package, HandCoins, LayoutList, LayoutGrid, BookOpen, Scale, ChevronDown, CircleAlert, MapPin, PackagePlus, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, RefreshCw, Undo2, FileDown, FileText, ChartNoAxesColumnIncreasing, BellRing, ShoppingCart, TrendingDown, Sprout } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "react-i18next";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { QuickStockUpdateDialog, type QuickStockEntry } from "@/components/QuickStockUpdateDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { buildWarehouseHistoryCsv, buildWarehouseHistoryPrintHtml, type WarehouseHistoryExportLabels, type WarehouseHistoryExportRow } from "@/lib/warehouseHistoryExport";
import { WarehouseMovementTrendChart } from "@/components/WarehouseMovementTrendChart";
import { WarehouseInventoryPanel } from "@/components/WarehouseInventoryPanel";
import { WarehousePermissionsPanel } from "@/components/WarehousePermissionsPanel";
import { warehouseTrendUnitKey, warehouseTrendUnitLabel, type WarehouseTrendMovement, type WarehouseTrendUnit } from "@/lib/warehouseMovementTrend";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useBetaAccess } from "@/hooks/useBetaAccess";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse } from "@/hooks/beta-integration.warehouse.access";
import { useQueryClient } from "@tanstack/react-query";

export default function Home() {
  const [, setLocation] = useLocation();
  const { isAuthenticated, isLoading, currentHousehold } = useUserAuth();
  const beta = useBetaAccess();

  // Mobile view mode – must be declared before any conditional returns (Hook-Regel)
  const [mobileView, setMobileView] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('home-mobile-view') as 'list' | 'grid') ?? 'list';
  });
  const handleSetMobileView = (v: 'list' | 'grid') => {
    setMobileView(v);
    localStorage.setItem('home-mobile-view', v);
  };

  // All translations – must be called unconditionally
  const { t } = useTranslation("common");
  const { t: tShopping } = useTranslation("shopping");
  const { t: tTasks } = useTranslation("tasks");
  const { t: tCalendar } = useTranslation("calendar");
  const { t: tProjects } = useTranslation("projects");
  const { t: tInventory } = useTranslation("inventory");
  const { t: tBorrows } = useTranslation("borrows");
  const { t: tHistory } = useTranslation("history");
  const { t: tNeighborhood } = useTranslation("neighborhood");
  const { t: tPlankiste } = useTranslation("plankiste");
  const { t: tBalance } = useTranslation("balance");

  useEffect(() => {
    // Wait for auth check to complete before redirecting
    if (isLoading) return;
    if (!isAuthenticated) {
      setLocation("/login");
      return;
    }
    if (!currentHousehold) {
      setLocation("/household-selection");
      return;
    }
  }, [isAuthenticated, isLoading, currentHousehold, setLocation]);

  // Show loading while checking auth
  if (isLoading || !isAuthenticated || !currentHousehold) {
    return null;
  }

  const displayHousehold = currentHousehold.householdName;

  const features = [
    {
      title: tShopping("title"),
      description: tShopping("messages.manageCategories"),
      icon: ShoppingBag,
      href: "/shopping",
      color: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      title: tTasks("title"),
      description: tTasks("messages.rotationAndSchedules"),
      icon: CheckSquare,
      href: "/tasks",
      color: "text-secondary",
      bgColor: "bg-secondary/10",
    },
    {
      title: tCalendar("title"),
      description: tCalendar("messages.overview"),
      icon: Calendar,
      href: "/calendar",
      color: "text-purple-600",
      bgColor: "bg-purple-50",
    },
    {
      title: tProjects("title"),
      description: tProjects("messages.planAndManage"),
      icon: FolderKanban,
      href: "/projects",
      color: "text-accent",
      bgColor: "bg-accent/10",
    },
    {
      title: tInventory("title"),
      description: tInventory("messages.manageAndOrganize"),
      icon: Package,
      href: "/inventory",
      color: "text-orange-600",
      bgColor: "bg-orange-50",
    },
    {
      title: tBorrows("title"),
      description: tBorrows("messages.description"),
      icon: HandCoins,
      href: "/borrows",
      color: "text-yellow-600",
      bgColor: "bg-yellow-50",
    },
    {
      title: tBalance("title"),
      description: tBalance("subtitle"),
      icon: Scale,
      href: "/balance",
      color: "text-emerald-700",
      bgColor: "bg-emerald-50",
    },
    {
      title: tPlankiste("homeTitle"),
      description: tPlankiste("homeDescription"),
      icon: BookOpen,
      href: "/plankiste",
      color: "text-amber-600",
      bgColor: "bg-amber-50",
    },
    {
      title: tHistory("title"),
      description: tHistory("messages.trackActivities"),
      icon: History,
      href: "/history",
      color: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      title: tNeighborhood("title"),
      description: tNeighborhood("messages.collaborate"),
      icon: Building2,
      href: "/neighborhood",
      color: "text-secondary",
      bgColor: "bg-secondary/10",
    },
    {
      title: t("nav.household"),
      description: t("household.members"),
      icon: Users,
      href: "/members",
      color: "text-accent",
      bgColor: "bg-accent/10",
    },
  ];

  return (
    <AppLayout>
      <div className="container py-8">
        <div className="mb-6 animate-fade-in">
          <h1 className="text-4xl font-bold mb-2">
            {t("messages.welcome")}, {currentHousehold.memberName}!
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-muted-foreground text-lg">{t("household.name")}:</span>
            <span className="text-lg font-medium">{displayHousehold}</span>
          </div>
          {/* Mobile view toggle – only visible on small screens, placed below household name */}
          <div className="flex md:hidden items-center gap-1 rounded-lg border bg-muted/40 p-0.5 mt-3 w-fit">
            <button
              onClick={() => handleSetMobileView('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                mobileView === 'list'
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-label={t("common:actions.listView", "Listen")}
            >
              <LayoutList className="h-4 w-4" />
              <span>{t("common:actions.listView", "Listen")}</span>
            </button>
            <button
              onClick={() => handleSetMobileView('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                mobileView === 'grid'
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              aria-label={t("common:actions.gridView", "Kacheln")}
            >
              <LayoutGrid className="h-4 w-4" />
              <span>{t("common:actions.gridView", "Kacheln")}</span>
            </button>
          </div>
        </div>

        {/* Desktop Grid */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <Card
                key={feature.href}
                className="cursor-pointer hover:shadow-lg transition-all duration-300 hover:-translate-y-1 animate-slide-up"
                style={{ animationDelay: `${index * 50}ms` }}
                onClick={() => setLocation(feature.href)}
              >
                <CardHeader>
                  <div className={`w-12 h-12 rounded-lg ${feature.bgColor} flex items-center justify-center mb-4`}>
                    <Icon className={`h-6 w-6 ${feature.color}`} />
                  </div>
                  <CardTitle className="text-xl">{feature.title}</CardTitle>
                  <CardDescription className="text-base">
                    {feature.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-sm text-muted-foreground">
                    {t("actions.clickToStart")}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Mobile List */}
        {mobileView === 'list' && (
          <div className="md:hidden grid grid-cols-1 gap-4">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <Card
                  key={feature.href}
                  className="cursor-pointer hover:shadow-lg transition-all duration-300 animate-slide-up"
                  style={{ animationDelay: `${index * 50}ms` }}
                  onClick={() => setLocation(feature.href)}
                >
                  <CardHeader>
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-lg ${feature.bgColor} flex items-center justify-center shrink-0`}>
                        <Icon className={`h-6 w-6 ${feature.color}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-lg">{feature.title}</CardTitle>
                        <CardDescription className="text-sm">
                          {feature.description}
                        </CardDescription>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                    </div>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        )}

        {/* Mobile Grid (compact tiles: icon + name only, 2 columns) */}
        {mobileView === 'grid' && (
          <div className="md:hidden grid grid-cols-2 gap-3">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <button
                  key={feature.href}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-card p-4 shadow-sm active:scale-95 transition-transform animate-slide-up text-center"
                  style={{ animationDelay: `${index * 30}ms` }}
                  onClick={() => setLocation(feature.href)}
                >
                  <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center`}>
                    <Icon className={`h-6 w-6 ${feature.color}`} />
                  </div>
                  <span className="text-sm font-medium leading-tight">{feature.title}</span>
                </button>
              );
            })}
          </div>
        )}
        {beta.enabled && <BetaHomeBoundary key={`${beta.generation}:${beta.userId}:${beta.householdId}:${beta.memberId}`} householdId={currentHousehold.householdId} memberId={currentHousehold.memberId} />}
      </div>
    </AppLayout>
  );
}

/** Same existing client/cache; only this additional subtree defaults to request abort. */
function BetaHomeBoundary(props: { householdId: number; memberId: number }) {
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  return <trpc.Provider client={utils.client} queryClient={queryClient} abortOnUnmount>
    <BetaHomeFeatures {...props} />
  </trpc.Provider>;
}

/** Mounted only with current personal+own-active-member proof. Its key partitions every identity/generation. */
function BetaHomeFeatures({ householdId, memberId }: { householdId: number; memberId: number }) {
  const [, setLocation] = useLocation();
  const beta = useBetaAccess({ householdId, memberId });
  const mounted = useRef(true);
  const controllers = useRef(new Set<AbortController>());
  const printWindows = useRef(new Set<Window>());
  const timers = useRef(new Set<number>());
  const urls = useRef(new Set<string>());
  const exportingRef = useRef(false);
  const [exporting, setExporting] = useState(false);
  const current = () => mounted.current && beta.isCurrent(snapshot);
  const navigate = (path: string) => { if (current()) setLocation(path); };
  const [quickStockEntry, setQuickStockEntry] = useState<QuickStockEntry | null>(null);
  const [movementToReverse, setMovementToReverse] = useState<{ id: number; itemName: string } | null>(null);
  const [reversalNote, setReversalNote] = useState("");
  const [selectedTrendUnitKey, setSelectedTrendUnitKey] = useState<string | null>(null);
  const [proWarehouseOpen, setProWarehouseOpen] = useState(true);
  const [gardenManagementOpen, setGardenManagementOpen] = useState(true);

  const { t } = useTranslation("common");
  const { t: tInventory, i18n } = useTranslation("inventory");
  const { t: tGarden } = useTranslation("garden");
  const utils = trpc.useUtils();
  const input = { householdId, memberId };
  const options = { enabled: beta.enabled, retry: false, trpc: { abortOnUnmount: true } } as const;
  const lowStock = trpc.warehouse.getLowStock.useQuery(input, options);
  const movementTrend = trpc.warehouse.getMovementTrend.useQuery({ ...input, days: 30 }, options);
  const insights = trpc.warehouseAdvanced.getDashboardInsights.useQuery(input, options);
  const garden = trpc.garden.overview.useQuery(input, options);
  const movements = trpc.warehouse.listMovements.useQuery({ ...input, limit: 8 }, options);
  // Open the shared role-read through our abortable observer before the role
  // hook/panels subscribe; tRPC's first queryFn supplies the request AbortSignal.
  const gate = useWarehouseAccess({ householdId, memberId });
  const snapshot = { ...gate };
  // The sixth source read (exportMovements) is deliberately imperative and never runs on mount.
  const lowStockItems = current() && lowStock.isSuccess && !lowStock.isFetching && !lowStock.isError ? lowStock.data : [];
  const warehouseMovementTrend = current() && movementTrend.isSuccess && !movementTrend.isFetching && !movementTrend.isError ? movementTrend.data : undefined;
  const warehouseInsights = current() && insights.isSuccess && !insights.isFetching && !insights.isError ? insights.data : undefined;
  const gardenOverview = current() && garden.isSuccess && !garden.isFetching && !garden.isError ? garden.data : undefined;
  const recentWarehouseMovements = current() && movements.isSuccess && !movements.isFetching && !movements.isError ? movements.data : [];
  const reverseMovementMutation = useWarehouseMutation(trpc.warehouse.reverseMovement, gate, "manager", {
    onSuccess: async () => {
      if (!current()) return;
      setMovementToReverse(null); setReversalNote("");
      await invalidateWarehouse(utils, gate);
      if (gate.current(snapshot, "manager")) toast.success(tInventory("warehouse.reversalSuccess"));
    },
    onError: (error) => { if (current()) toast.error(error.message || tInventory("warehouse.reversalError")); },
  });
  const addReorderSuggestions = useWarehouseMutation(trpc.warehouseAdvanced.addReorderSuggestionsToShopping, gate, "operator", {
    onSuccess: async (result) => {
      if (!gate.current(snapshot, "operator")) return;
      await utils.shopping.list.invalidate({ householdId });
      if (!gate.current(snapshot, "operator")) return;
      await invalidateWarehouse(utils, gate);
      if (gate.current(snapshot, "operator")) toast.success(tInventory("warehouse.reorderAdded", { count: result.added }));
    },
    onError: (error) => { if (current()) toast.error(error.message || tInventory("warehouse.reorderError")); },
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controllers.current.forEach(controller => controller.abort());
      timers.current.forEach(timer => window.clearTimeout(timer));
      printWindows.current.forEach(child => { child.onload = null; child.close(); });
      urls.current.forEach(url => URL.revokeObjectURL(url));
      controllers.current.clear(); timers.current.clear(); printWindows.current.clear(); urls.current.clear();
    };
  }, []);
  useEffect(() => {
    if (!beta.enabled) { setQuickStockEntry(null); setMovementToReverse(null); setReversalNote(""); }
  }, [beta.enabled]);
  useEffect(() => {
    const scroll = () => {
      const id = window.location.hash.slice(1);
      if (!current() || (id !== "profi-lager" && id !== "beetmanagement")) return;
      if (id === "profi-lager") setProWarehouseOpen(true); else setGardenManagementOpen(true);
      const timer = window.setTimeout(() => { timers.current.delete(timer); if (current()) document.getElementById(id)?.scrollIntoView?.({ block: "start" }); }, 0);
      timers.current.add(timer);
    };
    scroll(); window.addEventListener("hashchange", scroll);
    return () => window.removeEventListener("hashchange", scroll);
  }, [beta.generation, householdId, memberId]);
  const trendUnits = (warehouseMovementTrend?.units ?? []) as WarehouseTrendUnit[];
  const trendMovements = (warehouseMovementTrend?.movements ?? []) as WarehouseTrendMovement[];
  const activeTrendUnitKey = selectedTrendUnitKey && trendUnits.some((unit) => warehouseTrendUnitKey(unit.unitId) === selectedTrendUnitKey)
    ? selectedTrendUnitKey
    : (trendUnits[0] ? warehouseTrendUnitKey(trendUnits[0].unitId) : null);
  const activeTrendUnit = trendUnits.find((unit) => warehouseTrendUnitKey(unit.unitId) === activeTrendUnitKey) ?? null;
  const noUnitLabel = tInventory("warehouse.trendNoUnit", "Ohne Einheit");
  const gardenBeds = gardenOverview?.beds ?? [];
  const gardenCareTasks = gardenOverview?.careTasks ?? [];

  const movementPresentation = (movement: typeof recentWarehouseMovements[number]) => {
    switch (movement.movementType) {
      case "inbound":
        return { icon: ArrowDownToLine, color: "text-emerald-600", surface: "bg-emerald-100 dark:bg-emerald-950/40", label: tInventory("warehouse.movementTypes.inbound", "Einlagerung"), amountPrefix: "+" };
      case "outbound":
        return { icon: ArrowUpFromLine, color: "text-rose-600", surface: "bg-rose-100 dark:bg-rose-950/40", label: tInventory("warehouse.movementTypes.outbound", "Entnahme"), amountPrefix: "−" };
      case "transfer":
        return { icon: ArrowLeftRight, color: "text-sky-600", surface: "bg-sky-100 dark:bg-sky-950/40", label: tInventory("warehouse.movementTypes.transfer", "Umlagerung"), amountPrefix: "→" };
      default:
        return { icon: RefreshCw, color: "text-amber-700", surface: "bg-amber-100 dark:bg-amber-950/40", label: tInventory("warehouse.movementTypes.correction", "Korrektur"), amountPrefix: Number(movement.quantity) >= 0 ? "+" : "−" };
    }
  };

  const movementLocations = (movement: typeof recentWarehouseMovements[number]) => {
    if (movement.movementType === "transfer") return [movement.sourceLocationName, movement.targetLocationName].filter(Boolean).join(" → ");
    if (movement.movementType === "outbound") return movement.sourceLocationName || "—";
    return movement.targetLocationName || "—";
  };

  const exportLabels: WarehouseHistoryExportLabels = {
    title: tInventory("warehouse.exportTitle", "Lagerhistorie"),
    generatedAt: tInventory("warehouse.exportGeneratedAt", "Erstellt am"),
    movementType: tInventory("warehouse.exportMovementType", "Bewegungsart"),
    item: tInventory("warehouse.exportItem", "Artikel"),
    locations: tInventory("warehouse.exportLocations", "Lagerorte"),
    quantity: tInventory("warehouse.exportQuantity", "Menge"),
    date: tInventory("warehouse.exportDate", "Zeitpunkt"),
    note: tInventory("warehouse.exportNote", "Notiz"),
    noNote: tInventory("warehouse.exportNoNote", "—"),
    movementTypes: {
      initial: tInventory("warehouse.movementTypes.initial", "Anfangsbestand"),
      inbound: tInventory("warehouse.movementTypes.inbound", "Einlagerung"),
      outbound: tInventory("warehouse.movementTypes.outbound", "Entnahme"),
      transfer: tInventory("warehouse.movementTypes.transfer", "Umlagerung"),
      correction: tInventory("warehouse.movementTypes.correction", "Korrektur"),
    },
  };

  async function exportHistory(format: "csv" | "pdf") {
    const captured = { ...gate };
    if (!mounted.current || exportingRef.current || !gate.current(captured)) return;
    // Open the blank print context inside the user gesture, not after awaiting
    // network data (which browsers block). No delayed callback opens a window.
    const printContext = format === "pdf" ? window.open("", "_blank") : null;
    if (format === "pdf" && !printContext) { toast.error(tInventory("warehouse.exportPdfBlocked")); return; }
    if (printContext) { printWindows.current.add(printContext); printContext.opener = null; }
    let printable = false;
    const controller = new AbortController(); controllers.current.add(controller);
    exportingRef.current = true; setExporting(true);
    try {
      const rows = await utils.client.warehouse.exportMovements.query(input, { signal: controller.signal });
      if (controller.signal.aborted || !mounted.current || !gate.current(captured)) return;
      if (!rows.length) { toast.error(tInventory("warehouse.exportEmpty")); return; }
      if (format === "csv") {
        const url = URL.createObjectURL(new Blob([buildWarehouseHistoryCsv(rows, exportLabels, i18n.language)], { type: "text/csv;charset=utf-8" }));
        urls.current.add(url);
        const anchor = document.createElement("a");
        try {
          if (!gate.current(captured)) return;
          anchor.href = url; anchor.download = `lagerhistorie-${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(anchor); anchor.click();
        } finally { anchor.remove(); URL.revokeObjectURL(url); urls.current.delete(url); }
      } else {
        if (!gate.current(captured)) return;
        const child = printContext!;
        if (child.closed) return;
        child.document.write(buildWarehouseHistoryPrintHtml(rows, exportLabels, i18n.language)); child.document.close();
        printable = true;
        const timer = window.setTimeout(() => {
          timers.current.delete(timer);
          if (!mounted.current || !gate.current(captured) || child.closed) { child.close(); printWindows.current.delete(child); return; }
          child.focus(); child.print();
        }, 200);
        timers.current.add(timer);
      }
    } catch (error) {
      if (!controller.signal.aborted && mounted.current && gate.current(captured)) toast.error(error instanceof Error ? error.message : tInventory("warehouse.movementError"));
    } finally {
      if (printContext && !printable) { printContext.close(); printWindows.current.delete(printContext); }
      controllers.current.delete(controller); exportingRef.current = false;
      if (mounted.current && beta.isCurrent(captured)) setExporting(false);
    }
  }
  if (!beta.enabled || !current()) return null;
  return <section className="mt-8" data-beta-home="true">
        <Collapsible id="profi-lager" open={proWarehouseOpen} onOpenChange={(open) => { if (current()) setProWarehouseOpen(open); }} className="mb-6 scroll-mt-6">
          <Card className="border-orange-200 bg-gradient-to-r from-orange-50 via-amber-50 to-background shadow-sm dark:border-orange-900/60 dark:from-orange-950/20 dark:via-amber-950/10">
            <CollapsibleTrigger asChild>
              <button type="button" className="flex w-full items-center gap-3 p-5 text-left transition-colors hover:bg-orange-100/40 dark:hover:bg-orange-900/10" aria-label={tInventory("warehouse.proWarehouse", "Profi-Lager")}>
                <span className="rounded-xl bg-orange-600 p-2.5 text-white"><Package className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1"><span className="block text-lg font-bold">{tInventory("warehouse.proWarehouse", "Profi-Lager")}</span><span className="mt-0.5 block text-sm text-muted-foreground">{tInventory("warehouse.proWarehouseDescription", "Bestände, Inventur, Warnungen, Planung und Lagerhistorie verwalten.")}</span></span>
                <span className="flex items-center gap-2 text-sm font-medium text-orange-800 dark:text-orange-200"><span className="hidden sm:inline">{proWarehouseOpen ? tInventory("warehouse.collapse", "Einklappen") : tInventory("warehouse.expand", "Öffnen")}</span><ChevronDown className={`h-5 w-5 transition-transform ${proWarehouseOpen ? "rotate-180" : ""}`} /></span>
              </button>
            </CollapsibleTrigger>
          </Card>
          <CollapsibleContent className="mt-4 space-y-6">
        {lowStockItems.length > 0 && (
          <Card className="mb-6 border-amber-400 bg-amber-50/70 shadow-sm dark:border-amber-700 dark:bg-amber-950/20">
            <CardHeader className="pb-3">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-amber-100 p-2 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                  <CircleAlert className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg text-amber-950 dark:text-amber-100">{tInventory("warehouse.lowStockTitle", "Mindestbestände unterschritten")}</CardTitle>
                  <CardDescription className="mt-1 text-amber-900/75 dark:text-amber-200/75">{tInventory("warehouse.dashboardLowStockDescription", "Diese Produkte benötigen Nachschub.")}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {lowStockItems.map((entry) => {
                  const unit = entry.unitSymbol || entry.unitName || "";
                  const quantity = Number(entry.quantity).toLocaleString(undefined, { maximumFractionDigits: 3 });
                  const minimum = Number(entry.minimumStock).toLocaleString(undefined, { maximumFractionDigits: 3 });
                  return (
                    <div
                      key={entry.stockId}
                      className="rounded-lg border border-amber-200 bg-background p-3 transition-all hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-sm dark:border-amber-900/60 dark:bg-background/50"
                    >
                      <button type="button" onClick={() => navigate(`/inventory/${entry.itemId}`)} className="group block w-full text-left">
                        <div className="flex items-start justify-between gap-3">
                          <span className="line-clamp-1 font-semibold group-hover:text-primary">{entry.itemName}</span>
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                        </div>
                        <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{entry.locationName}</span>
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                          <span className="font-medium text-destructive">{tInventory("warehouse.dashboardCurrentStock", { quantity: `${quantity}${unit ? ` ${unit}` : ""}`, defaultValue: "Bestand: {{quantity}}" })}</span>
                          <span className="text-muted-foreground">{tInventory("warehouse.dashboardMinimum", { minimum: `${minimum}${unit ? ` ${unit}` : ""}`, defaultValue: "Mindestbestand: {{minimum}}" })}</span>
                        </div>
                      </button>
                      <Button type="button" variant="outline" size="sm" className="mt-3 w-full" disabled={!gate.can("operator")} onClick={() => { if (gate.current(snapshot, "operator")) setQuickStockEntry(entry); }}>
                        <PackagePlus className="mr-2 h-4 w-4" />{tInventory("warehouse.quickUpdate", "Bestand aktualisieren")}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {warehouseInsights && (warehouseInsights.alerts.length > 0 || warehouseInsights.reorderSuggestions.length > 0 || warehouseInsights.forecasts.length > 0) && (
          <div className="mb-6 grid gap-4 xl:grid-cols-3">
            <Card className="border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/15">
              <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><BellRing className="h-4 w-4 text-amber-700" />{tInventory("warehouse.alerts", "Lagerwarnungen")}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {warehouseInsights.alerts.length === 0 ? <p className="text-sm text-muted-foreground">{tInventory("warehouse.noAlerts", "Keine offenen Lagerwarnungen.")}</p> : warehouseInsights.alerts.slice(0, 4).map((alert) => <button key={`${alert.kind}-${alert.itemId}-${alert.detail}`} type="button" className="block w-full rounded-md bg-background/70 p-2 text-left text-sm hover:bg-background" onClick={() => navigate(`/inventory/${alert.itemId}`)}><div className="flex items-center justify-between gap-2"><span className="font-medium">{alert.title}</span>{alert.kind === "inventory_difference" && <span className="rounded-full bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground">{tInventory("warehouse.alertInventoryDifference", "Inventurdifferenz")}</span>}</div><span className="mt-0.5 block text-xs text-muted-foreground">{alert.detail}</span></button>)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><ShoppingCart className="h-4 w-4 text-primary" />{tInventory("warehouse.reorderSuggestions", "Bestellvorschläge")}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {warehouseInsights.reorderSuggestions.length === 0 ? <p className="text-sm text-muted-foreground">{tInventory("warehouse.noReorderSuggestions", "Aktuell sind keine Bestellvorschläge vorhanden.")}</p> : <><div className="space-y-2">{warehouseInsights.reorderSuggestions.slice(0, 4).map((suggestion) => <div key={`${suggestion.itemId}-${suggestion.locationId}`} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{suggestion.itemName}</span><span className="shrink-0 font-medium">{Number(suggestion.suggestedQuantity).toLocaleString()} {suggestion.unitSymbol || suggestion.unitName || ""}</span></div>)}</div><Button size="sm" className="w-full" disabled={!gate.can("operator") || addReorderSuggestions.isPending} onClick={() => addReorderSuggestions.mutate({ householdId: householdId, memberId: memberId, suggestions: warehouseInsights.reorderSuggestions.map((suggestion) => ({ itemId: suggestion.itemId, quantity: Number(suggestion.suggestedQuantity) })).filter((suggestion) => suggestion.quantity > 0) })}>{tInventory("warehouse.addToShopping", "Zur Einkaufsliste hinzufügen")}</Button></>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><TrendingDown className="h-4 w-4 text-rose-600" />{tInventory("warehouse.consumptionForecast", "Verbrauch & Nachkauf")}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {warehouseInsights.forecasts.length === 0 ? <p className="text-sm text-muted-foreground">{tInventory("warehouse.noForecasts", "Noch nicht genügend Verbrauchsdaten vorhanden.")}</p> : warehouseInsights.forecasts.slice(0, 4).map((forecast) => <div key={forecast.itemId} className="rounded-md bg-muted/50 p-2 text-sm"><div className="flex justify-between gap-2"><span className="truncate font-medium">{forecast.itemName}</span><span className="shrink-0">{Number(forecast.averageDailyConsumption).toLocaleString(undefined, { maximumFractionDigits: 2 })} {forecast.unitSymbol || forecast.unitName || ""}/{tInventory("warehouse.day", "Tag")}</span></div><p className="mt-1 text-xs text-muted-foreground">{forecast.daysUntilReorder === null ? tInventory("warehouse.noForecastDate", "Kein Nachkauftermin berechenbar") : tInventory("warehouse.reorderInDays", { count: forecast.daysUntilReorder, defaultValue: "Nachkauf in {{count}} Tagen" })}</p></div>)}
              </CardContent>
            </Card>
          </div>
        )}

        <Card className="mb-6">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-sky-100 p-2 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"><ChartNoAxesColumnIncreasing className="h-5 w-5" /></div>
                <div>
                  <CardTitle className="text-lg">{tInventory("warehouse.trendTitle", "Bestandsentwicklung der letzten 30 Tage")}</CardTitle>
                  <CardDescription className="mt-1">{tInventory("warehouse.trendDescription", "Der Gesamtbestand wird pro Mengeneinheit getrennt aus Zu- und Abgängen berechnet.")}</CardDescription>
                </div>
              </div>
              {trendUnits.length > 1 && activeTrendUnitKey && (
                <Select value={activeTrendUnitKey} onValueChange={(value) => { if (current()) setSelectedTrendUnitKey(value); }}>
                  <SelectTrigger className="h-8 w-[150px]" aria-label={tInventory("warehouse.trendUnit", "Mengeneinheit")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {trendUnits.map((unit) => <SelectItem key={warehouseTrendUnitKey(unit.unitId)} value={warehouseTrendUnitKey(unit.unitId)}>{warehouseTrendUnitLabel(unit, noUnitLabel)}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <WarehouseMovementTrendChart
              movements={trendMovements}
              locale={i18n.language}
              currentQuantity={activeTrendUnit?.currentQuantity ?? "0"}
              unitId={activeTrendUnit?.unitId ?? null}
              unitLabel={activeTrendUnit ? warehouseTrendUnitLabel(activeTrendUnit, noUnitLabel) : noUnitLabel}
              labels={{
                noData: tInventory("warehouse.trendEmpty", "Für diese Mengeneinheit liegen keine Bestandsdaten der letzten 30 Tage vor."),
                stock: tInventory("warehouse.trendStock", "Bestand"),
                inbound: tInventory("warehouse.movementTypes.inbound", "Einlagerung"),
                outbound: tInventory("warehouse.movementTypes.outbound", "Entnahme"),
                transfer: tInventory("warehouse.movementTypes.transfer", "Umlagerung"),
                correction: tInventory("warehouse.movementTypes.correction", "Korrektur"),
              }}
            />
          </CardContent>
        </Card>

        <WarehouseInventoryPanel householdId={householdId} memberId={memberId} />

        <WarehousePermissionsPanel householdId={householdId} memberId={memberId} />

        <Card className="mb-6">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-primary/10 p-2 text-primary"><History className="h-5 w-5" /></div>
                <div>
                  <CardTitle className="text-lg">{tInventory("warehouse.dashboardHistoryTitle", "Letzte Lagerbewegungen")}</CardTitle>
                  <CardDescription className="mt-1">{tInventory("warehouse.dashboardHistoryDescription", "Ein- und Ausgänge sowie Umlagerungen und Korrekturen im Überblick.")}</CardDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={exporting || !gate.current(snapshot)} onClick={() => void exportHistory("csv")}><FileDown className="mr-1.5 h-4 w-4" />{tInventory("warehouse.exportCsv", "CSV")}</Button>
                <Button type="button" variant="outline" size="sm" disabled={exporting || !gate.current(snapshot)} onClick={() => void exportHistory("pdf")}><FileText className="mr-1.5 h-4 w-4" />{tInventory("warehouse.exportPdf", "PDF")}</Button>
                <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => navigate("/inventory")}>{tInventory("warehouse.openInventory", "Inventar öffnen")}</button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {recentWarehouseMovements.length === 0 ? (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">{tInventory("warehouse.dashboardHistoryEmpty", "Noch keine Lagerbewegungen vorhanden.")}</p>
            ) : (
              <div className="divide-y rounded-lg border">
                {recentWarehouseMovements.map((movement) => {
                  const presentation = movementPresentation(movement);
                  const Icon = presentation.icon;
                  const quantity = Math.abs(Number(movement.quantity)).toLocaleString(undefined, { maximumFractionDigits: 3 });
                  const canReverse = gate.can("manager") && !movement.reversalOfMovementId && !movement.reversedByMovementId;
                  return (
                    <div key={movement.id} className="group flex items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/50">
                      <button type="button" onClick={() => navigate(`/inventory/${movement.itemId}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${presentation.surface} ${presentation.color}`}><Icon className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-3"><span className="truncate font-medium group-hover:text-primary">{movement.itemName}</span><span className={`shrink-0 text-sm font-semibold ${presentation.color}`}>{presentation.amountPrefix} {quantity}</span></span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground"><span>{presentation.label}</span><span>·</span><span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{movementLocations(movement)}</span><span>·</span><time dateTime={new Date(movement.createdAt).toISOString()}>{new Date(movement.createdAt).toLocaleString()}</time></span>
                          {movement.note && <span className="mt-1 block truncate text-xs text-muted-foreground">{movement.note}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                      </button>
                      {canReverse ? (
                        <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => { if (!gate.current(snapshot, "manager")) return; setReversalNote(""); setMovementToReverse({ id: movement.id, itemName: movement.itemName }); }}><Undo2 className="mr-1.5 h-3.5 w-3.5" />{tInventory("warehouse.undoMovement", "Rückgängig")}</Button>
                      ) : (
                        <span className="shrink-0 text-xs text-muted-foreground">{movement.reversalOfMovementId ? tInventory("warehouse.reversalEntry", "Gegenbuchung") : tInventory("warehouse.reversed", "Rückgängig gemacht")}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
          </CollapsibleContent>
        </Collapsible>

        <Collapsible id="beetmanagement" open={gardenManagementOpen} onOpenChange={(open) => { if (current()) setGardenManagementOpen(open); }} className="mb-6 scroll-mt-6">
          <Card className="border-emerald-200 bg-gradient-to-r from-emerald-50 via-lime-50 to-background shadow-sm dark:border-emerald-900/60 dark:from-emerald-950/20 dark:via-lime-950/10">
            <CollapsibleTrigger asChild>
              <button type="button" className="flex w-full items-center gap-3 p-5 text-left transition-colors hover:bg-emerald-100/40 dark:hover:bg-emerald-900/10" aria-label={tGarden("title", "Beetmanagement")}>
                <span className="rounded-xl bg-emerald-600 p-2.5 text-white"><Sprout className="h-6 w-6" /></span>
                <span className="min-w-0 flex-1"><span className="block text-lg font-bold">{tGarden("title", "Beetmanagement")}</span><span className="mt-0.5 block text-sm text-muted-foreground">{tGarden("subtitle", "Beete, Bepflanzungen und Pflege übersichtlich planen.")}</span></span>
                <span className="flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-200"><span className="hidden sm:inline">{gardenManagementOpen ? tInventory("warehouse.collapse", "Einklappen") : tInventory("warehouse.expand", "Öffnen")}</span><ChevronDown className={`h-5 w-5 transition-transform ${gardenManagementOpen ? "rotate-180" : ""}`} /></span>
              </button>
            </CollapsibleTrigger>
          </Card>
          <CollapsibleContent className="mt-4">
            <Card className="border-emerald-100 dark:border-emerald-900/50">
              <CardContent className="space-y-4 p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/20"><span className="block text-2xl font-bold text-emerald-800 dark:text-emerald-200">{gardenBeds.length}</span><span className="text-sm text-muted-foreground">{tGarden("beds.title", "Meine Beete")}</span></div>
                  <div className="rounded-lg bg-lime-50 p-3 dark:bg-lime-950/20"><span className="block text-2xl font-bold text-lime-800 dark:text-lime-200">{gardenCareTasks.length}</span><span className="text-sm text-muted-foreground">{tGarden("care.title", "Nächste Pflege")}</span></div>
                </div>
                {gardenBeds.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{tGarden("empty.description", "Lege dein erstes Beet an und plane Bepflanzungen Schritt für Schritt.")}</p> : <div className="grid gap-2 sm:grid-cols-3">{gardenBeds.slice(0, 3).map((bed) => <button type="button" key={bed.id} onClick={() => navigate(`/garden#beet-${bed.id}`)} className="rounded-lg border p-3 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20"><span className="block truncate font-medium">{bed.name}</span><span className="mt-1 block text-xs text-muted-foreground">{tGarden(`types.${bed.bedType}`)}</span></button>)}</div>}
                <div className="flex flex-wrap gap-2"><Button type="button" onClick={() => navigate("/garden")}><Sprout className="mr-2 h-4 w-4" />{tGarden("title", "Beetmanagement")}</Button><Button type="button" variant="outline" onClick={() => navigate("/garden#neues-beet")}><PackagePlus className="mr-2 h-4 w-4" />{tGarden("actions.newBed", "Neues Beet")}</Button></div>
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>

        {quickStockEntry && gate.can("operator") && <QuickStockUpdateDialog
          open={quickStockEntry !== null}
          onOpenChange={(open) => { if (!open) setQuickStockEntry(null); }}
          householdId={householdId}
          memberId={memberId}
          entry={quickStockEntry}
        />}
        <AlertDialog open={movementToReverse !== null && gate.can("manager")} onOpenChange={(open) => { if (!open && !reverseMovementMutation.isPending) { setMovementToReverse(null); setReversalNote(""); } }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{tInventory("warehouse.undoMovementTitle", "Bestandsänderung rückgängig machen?")}</AlertDialogTitle>
              <AlertDialogDescription>{tInventory("warehouse.undoMovementDescription", { item: movementToReverse?.itemName ?? "", defaultValue: "Für {{item}} wird eine Gegenbuchung erstellt. Die ursprüngliche Bewegung bleibt zur Nachvollziehbarkeit erhalten." })}</AlertDialogDescription>
            </AlertDialogHeader>
            <div>
              <label htmlFor="reversal-note" className="text-sm font-medium">{tInventory("warehouse.reversalNote", "Grund der Stornierung (optional)")}</label>
              <Textarea id="reversal-note" value={reversalNote} onChange={(event) => setReversalNote(event.target.value)} placeholder={tInventory("warehouse.reversalNotePlaceholder", "Zum Beispiel: falsche Menge erfasst") } maxLength={1000} className="mt-2 min-h-20 resize-y" />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={reverseMovementMutation.isPending}>{t("actions.cancel", "Abbrechen")}</AlertDialogCancel>
              <AlertDialogAction disabled={!gate.can("manager") || reverseMovementMutation.isPending} onClick={(event) => { event.preventDefault(); if (gate.current(snapshot, "manager") && movementToReverse) reverseMovementMutation.mutate({ householdId: householdId, memberId: memberId, movementId: movementToReverse.id, note: reversalNote.trim() || undefined }); }}>{reverseMovementMutation.isPending ? tInventory("warehouse.undoing", "Wird rückgängig gemacht …") : tInventory("warehouse.undoMovement", "Rückgängig")}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

  </section>;
}
