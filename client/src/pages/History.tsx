import { useQuery } from "@tanstack/react-query";
import { useBetaAccess } from "@/hooks/useBetaAccess";
import { filterActivitiesForBeta } from "@shared/betaActivityVisibility";
import { ActivityIntegrationDetails } from "@/beta-integration.activities.details";
import { formatBorrowDate } from "@/lib/utils";
import { useEffect, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useTranslation } from "react-i18next";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { trpc } from "@/lib/trpc";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { 
  ArrowLeft, 
  ShoppingCart, 
  CheckCircle2, 
  Target, 
  Bell,
  MessageSquare,
  Image as ImageIcon,
  Filter,
  Search,
  FileText,
  History as HistoryIcon
} from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { format } from "date-fns";
import { getDateFnsLocaleSync } from "@/lib/i18n";
import { formatTaskHistoryValue, getHistoryChangeValue } from "@/lib/activityHistoryDisplay";
import { formatQuantityDisplay } from "../../../shared/quantityDisplay";
import { getBalanceTaskLink } from "../../../shared/balanceTaskContext";
import { BottomNav } from "@/components/BottomNav";
import { mergeShoppingDetails } from "@shared/shoppingDetails";
import { normalizeReceiptPhotos, ReceiptPhotos } from "@/components/ReceiptPhotos";

export default function History() {
  const { t, i18n } = useTranslation(["history", "common", "balance", "shopping", "inventory"]);
  const dateFnsLocale = getDateFnsLocaleSync(i18n.language);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const focusedActivityId = Number(new URLSearchParams(search).get("activityId")) || undefined;
  const { household, member, isAuthenticated } = useCompatAuth();
  const betaAccess = useBetaAccess({ householdId: household?.householdId, memberId: member?.memberId });
  const [filterType, setFilterType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
  };

  const historyUtils = trpc.useUtils();
  // Separate identity/visibility epochs: an earlier ON result must not disclose
  // additional totals or records to OFF/loading or another A->B->A generation.
  const { data, isLoading } = useQuery({
    queryKey: ["beta-integration.activities.history", betaAccess.generation, betaAccess.userId, household?.householdId, member?.memberId, betaAccess.enabled, itemsPerPage, currentPage, focusedActivityId, filterType],
    queryFn: ({ signal }) => {
      const request = {
      householdId: household!.householdId,
      betaDetailsRequested: betaAccess.enabled,
      limit: itemsPerPage,
      offset: (currentPage - 1) * itemsPerPage,
      activityId: focusedActivityId,
      activityType: filterType === "all" ? undefined : (filterType as any),
      };
      return historyUtils.client.household.getActivityHistory.query(request, { signal });
    },
    enabled: !!household?.householdId,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
  const { data: householdCategories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household?.householdId },
  );
  
  const activities = filterActivitiesForBeta(data?.activities || [], betaAccess.enabled);
  const totalItems = data?.total || 0;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  useEffect(() => {
    if (!focusedActivityId || !activities.some((activity) => activity.id === focusedActivityId)) return;
    window.setTimeout(() => document.getElementById(`activity-${focusedActivityId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }, [activities, focusedActivityId]);

  // Auth check removed - AppLayout handles this

  const filteredActivities = activities.filter((activity) => {
    const matchesSearch = 
      searchQuery === "" ||
      activity.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      activity.comment?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const filterOptions = [
    { value: "all", label: t("common:labels.allTypes", "Alle") },
    { value: "task", label: t("tasks:title", "Aufgaben") },
    { value: "shopping", label: t("shopping:title", "Einkauf") },
    { value: "inventory", label: t("inventory:title", "Inventar") },
    { value: "borrow", label: t("borrows:title", "Ausleihen") },
    { value: "project", label: t("projects:title", "Projekte") },
    { value: "member", label: t("members:title", "Mitglieder") },
    { value: "calendar", label: t("calendar:title", "Kalender") },
  ];

  const getActivityIcon = (type: string, action: string) => {
    if (type === "borrow" || action.startsWith("borrow_")) {
      if (action === "borrow_revoked" || action === "borrow_rejected") return <Bell className="h-5 w-5" />;
      if (action === "borrow_approved" || action === "borrow_auto_approved") return <CheckCircle2 className="h-5 w-5" />;
      return <Bell className="h-5 w-5" />;
    }
    if (type === "shopping") return <ShoppingCart className="h-5 w-5" />;
    if (action === "completed") return <CheckCircle2 className="h-5 w-5" />;
    if (action === "milestone") return <Target className="h-5 w-5" />;
    if (action === "reminder") return <Bell className="h-5 w-5" />;
    if (action === "borrow_revoked") return <Bell className="h-5 w-5" />;
    if (action === "borrow_rejected") return <Bell className="h-5 w-5" />;
    if (action === "item_added") return <ShoppingCart className="h-5 w-5" />;
    if (action === "item_removed") return <ShoppingCart className="h-5 w-5" />;
    if (action === "borrow_approved") return <CheckCircle2 className="h-5 w-5" />;
    if (action === "borrow_auto_approved") return <CheckCircle2 className="h-5 w-5" />;
    if (action === "borrow_requested") return <Bell className="h-5 w-5" />;
    return <CheckCircle2 className="h-5 w-5" />;
  };

  const getActivityColor = (type: string, action: string) => {
    if (type === "borrow") {
      if (action === "borrow_revoked" || action === "borrow_rejected") return "text-red-600 bg-red-50";
      if (action === "borrow_approved" || action === "borrow_auto_approved") return "text-emerald-600 bg-emerald-50";
      if (action === "borrow_returned") return "text-teal-600 bg-teal-50";
      if (action === "borrow_cancelled") return "text-orange-600 bg-orange-50";
      return "text-blue-600 bg-blue-50";
    }
    if (type === "shopping") return "text-blue-600 bg-blue-50";
    if (action === "completed") return "text-green-600 bg-green-50";
    if (action === "milestone") return "text-purple-600 bg-purple-50";
    if (action === "reminder") return "text-yellow-600 bg-yellow-50";
    if (action === "borrow_revoked") return "text-red-600 bg-red-50";
    if (action === "borrow_rejected") return "text-red-600 bg-red-50";
    if (action === "item_added") return "text-indigo-600 bg-indigo-50";
    if (action === "item_removed") return "text-orange-600 bg-orange-50";
    if (action === "borrow_approved") return "text-emerald-600 bg-emerald-50";
    if (action === "borrow_auto_approved") return "text-emerald-600 bg-emerald-50";
    if (action === "borrow_requested") return "text-blue-600 bg-blue-50";
    return "text-gray-600 bg-gray-50";
  };

  const parsePhotoUrls = (activity: any): {url: string, filename: string}[] => {
    try {
      if (activity.photoUrls) {
        return normalizeReceiptPhotos(activity.photoUrls);
      }
      // Fallback to single photoUrl (old format)
      if (activity.photoUrl) {
        return [{url: activity.photoUrl, filename: t("common:labels.photo", "Foto")}];
      }
    } catch (error) {
      console.error("Error parsing photoUrls:", error);
    }
    return [];
  };

  const parseFileUrls = (activity: any): {url: string, filename: string}[] => {
    try {
      if (activity.fileUrls) {
        if (typeof activity.fileUrls === "string") {
          return JSON.parse(activity.fileUrls);
        }
        if (Array.isArray(activity.fileUrls)) {
          return activity.fileUrls;
        }
      }
    } catch (error) {
      console.error("Error parsing fileUrls:", error);
    }
    return [];
  };

  return (
    <AppLayout>
      <div className="container py-6 max-w-4xl pb-24">
        <PageHeader
          icon={HistoryIcon}
          iconColor="text-primary"
          iconBg="bg-primary/10"
          title={t("history:title", "Aktivitätsverlauf")}
        />

        {/* Filters */}
        <div className="mb-6 space-y-3">
          {/* Search */}
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Input
              placeholder={t("common:actions.search", "Suchen...")}
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="flex-1"
            />
          </div>
          {/* Filter chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-4 w-4 text-muted-foreground shrink-0" />
            {filterOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => { setFilterType(opt.value); setCurrentPage(1); }}
                className={`px-3 py-1 rounded-full text-sm font-medium transition-colors border ${
                  filterType === opt.value
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:border-primary hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Top controls: summary + items-per-page + pagination */}
        {!isLoading && totalItems > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            {/* Left: summary + items-per-page */}
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-sm text-muted-foreground">
                {t("common:pagination.showingOf", "{{from}}–{{to}} von {{total}}", {
                  from: (currentPage - 1) * itemsPerPage + 1,
                  to: Math.min(currentPage * itemsPerPage, totalItems),
                  total: totalItems,
                })}
              </p>
              <div className="flex items-center gap-1.5">
                <span className="text-sm text-muted-foreground">{t("common:pagination.perPage", "pro Seite:")}</span>
                <Select value={String(itemsPerPage)} onValueChange={handleItemsPerPageChange}>
                  <SelectTrigger className="h-8 w-20 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="40">40</SelectItem>
                    <SelectItem value="60">60</SelectItem>
                    <SelectItem value="80">80</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Right: top pagination (only when >1 page) */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1 || isLoading}
                >
                  {t("common:actions.back", "Zurück")}
                </Button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) pageNum = i + 1;
                  else if (currentPage <= 3) pageNum = i + 1;
                  else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                  else pageNum = currentPage - 2 + i;
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      disabled={isLoading}
                      className="w-9"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages || isLoading}
                >
                  {t("common:actions.next", "Weiter")}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {t("common:labels.pageOf", "Seite {{current}} von {{total}}", { current: currentPage, total: totalPages })}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Activities list */}
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">
            {t("common:loading", "Lädt...")}
          </div>
        ) : filteredActivities.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-muted-foreground">
              {searchQuery || filterType !== "all"
                ? t("history:noActivitiesFiltered", "Keine Aktivitäten gefunden, die Ihren Filterkriterien entsprechen.")
                : t("history:noActivities", "Noch keine Aktivitäten vorhanden.")}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredActivities.map((activity) => {
              const photoUrls = parsePhotoUrls(activity);
              const isReceiptActivity = activity.action.startsWith("balance_entry_") ||
                (activity.activityType === "shopping" && activity.action === "completed_batch");
              const settlementSnapshot = (activity.metadata as any)?.settlement;
              const isSettlementActivity = activity.action.startsWith("balance_settlement_") && settlementSnapshot;
              const settlementValue = isSettlementActivity ? Number(settlementSnapshot.amount).toLocaleString(i18n.language, { style: "currency", currency: "EUR" }) : "";
              
              return (
                <Card id={`activity-${activity.id}`} key={activity.id} className={`shadow-sm hover:shadow-md transition-shadow ${activity.id === focusedActivityId ? "ring-2 ring-primary ring-offset-2" : ""}`}>
                  <CardContent className="p-4">
                    <div className="flex gap-3">
                      {/* Icon */}
                      <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${getActivityColor(activity.activityType, activity.action)}`}>
                        {getActivityIcon(activity.activityType, activity.action)}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                          <p className="min-w-0 break-words font-medium">{isSettlementActivity ? `${t(`history:actions.${activity.action}`)}: ${t("balance:settlementPaidFromTo", { payer: settlementSnapshot.payerMemberName, recipient: settlementSnapshot.recipientMemberName })} (${settlementValue})` : activity.action === "warehouse_regular_quantity_reconciled" ? t("inventory:warehouse.quantityReconciliation.title") : activity.description}</p>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {format(new Date(activity.createdAt), "dd.MM.yyyy HH:mm", { locale: dateFnsLocale })}
                          </span>
                        </div>

                        {/* Member name */}
                        <p className="text-sm text-muted-foreground mb-2">
                          {t("common:labels.by", "von")} {activity.memberName || t("common:labels.unknown", "Unbekannt")}
                        </p>

                        {betaAccess.enabled && <ActivityIntegrationDetails metadata={activity.metadata} action={activity.action} t={t} />}

                        {/* Task details */}
                        {activity.taskDetails && (
                          <div className="mt-2 p-3 bg-accent/10 rounded-lg border border-accent/20">
                            <div className="space-y-1.5">
                              <div className="flex items-start gap-2">
                                <span className="text-xs font-semibold text-accent">{t("tasks:title", "Aufgabe")}:</span>
                                <span className="text-sm font-medium">{activity.taskDetails.name}</span>
                              </div>
                              {activity.taskDetails.description && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">{t("common:labels.description", "Beschreibung")}:</span>
                                  <span className="text-sm text-muted-foreground">{activity.taskDetails.description}</span>
                                </div>
                              )}
                              {activity.taskDetails.assignedToName && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">{t("tasks:labels.assignedTo", "Verantwortlich")}:</span>
                                  <span className="text-sm">{activity.taskDetails.assignedToName}</span>
                                </div>
                              )}
                              {activity.taskDetails.assignedTo && !activity.taskDetails.assignedToName && Array.isArray(activity.taskDetails.assignedTo) && activity.taskDetails.assignedTo.length > 0 && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">{t("tasks:labels.assignedTo", "Verantwortlich")}:</span>
                                  <span className="text-sm text-muted-foreground">{t("common:labels.unknown", "Unbekannt")}</span>
                                </div>
                              )}
                              {(activity.taskDetails.dueDate || (activity.metadata && (activity.metadata as any).originalDueDate)) && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">
                                    {activity.action === "completed" ? t("calendar:completedOn", "Termin am:") : t("tasks:dueDate", "Fällig:")}
                                  </span>
                                  <span className="text-sm">
                                    {format(
                                      new Date((activity.metadata && (activity.metadata as any).originalDueDate) || activity.taskDetails.dueDate),
                                      "Pp",
                                      { locale: dateFnsLocale }
                                    )}
                                  </span>
                                </div>
                              )}
                              {Array.isArray((activity.taskDetails as any).prerequisites) && (activity.taskDetails as any).prerequisites.length > 0 && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">{t("tasks:prerequisites", "Voraussetzungen")}:</span>
                                  <span className="text-sm text-muted-foreground">
                                    {(activity.taskDetails as any).prerequisites.map((dependency: { id: number; name: string }) => dependency.name).join(", ")}
                                  </span>
                                </div>
                              )}
                              {Array.isArray((activity.taskDetails as any).followups) && (activity.taskDetails as any).followups.length > 0 && (
                                <div className="flex items-start gap-2">
                                  <span className="text-xs font-semibold text-accent">{t("tasks:followups", "Folgeaufgaben")}:</span>
                                  <span className="text-sm text-muted-foreground">
                                    {(activity.taskDetails as any).followups.map((dependency: { id: number; name: string }) => dependency.name).join(", ")}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {activity.metadata && (activity.metadata as any).fieldChanges && Object.keys((activity.metadata as any).fieldChanges).length > 0 && (() => {
                          const fieldChanges = (activity.metadata as any).fieldChanges as Record<string, any>;
                          const fieldLabels: Record<string, string> = {
                            name: t("tasks:labels.name", "Name"), description: t("common:labels.description", "Beschreibung"),
                            assignedTo: t("tasks:labels.assignedTo", "Verantwortlich"), dueDate: t("tasks:dueDate", "Fälligkeitsdatum"),
                            frequency: t("tasks:labels.frequency", "Wiederholung"), repeatInterval: t("tasks:labels.repeatInterval", "Intervall"),
                            repeatUnit: t("tasks:labels.repeatUnit", "Einheit"), enableRotation: t("tasks:labels.rotation", "Rotation"),
                            requiredPersons: t("tasks:labels.requiredPersons", "Benötigte Personen"), projectIds: t("projects:title", "Projekte"),
                            customFrequencyDays: t("tasks:labels.customFrequencyDays", "Benutzerdefiniertes Intervall"),
                            irregularRecurrence: t("tasks:labels.irregularRecurrence", "Unregelmäßige Wiederholung"),
                            monthlyRecurrenceMode: t("tasks:labels.monthlyRecurrence", "Monatliche Wiederholung"),
                            monthlyWeekday: t("tasks:labels.monthlyWeekday", "Monatlicher Wochentag"),
                            monthlyOccurrence: t("tasks:labels.monthlyOccurrence", "Monatliches Vorkommen"),
                            durationDays: t("tasks:labels.durationDays", "Dauer in Tagen"), durationMinutes: t("tasks:labels.durationMinutes", "Dauer in Minuten"),
                          };
                          const renderValue = (field: string, change: any, side: "old" | "new") => {
                            return formatTaskHistoryValue(
                              t,
                              field,
                              getHistoryChangeValue(change, side),
                              field === "categoryIds"
                                ? (categoryId) => householdCategories.find((category: any) => category.id === Number(categoryId))?.name ?? `#${categoryId}`
                                : undefined,
                            );
                          };
                          return (
                            <div className="mt-2 rounded-md border border-amber-200 bg-amber-50/60 p-2 text-xs">
                              {Object.entries(fieldChanges).map(([field, change]) => (
                                <div key={field} className="break-words py-0.5">
                                  <span className="font-semibold">{fieldLabels[field] ?? field}:</span>{" "}
                                  <span className="text-muted-foreground line-through">{renderValue(field, change, "old")}</span>
                                  <span className="mx-1">→</span>
                                  <span className="font-medium text-green-700">{renderValue(field, change, "new")}</span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}

                        {activity.action.startsWith("balance_entry_") && (activity.metadata as any)?.balance && (() => {
                          const balance = (activity.metadata as any).balance;
                          const minutes = Number(balance.minutes ?? 0);
                          const taskLink = getBalanceTaskLink(balance);
                          const isTaskEntry = balance.sourceType === "task" || balance.sourceType === "milestone";
                          const isShoppingEntry = balance.sourceType === "shopping";
                          const completionHistoryLink = (isTaskEntry || isShoppingEntry) && Number.isInteger(balance.sourceActivityId) && balance.sourceActivityId > 0
                            ? `/history?activityId=${balance.sourceActivityId}`
                            : null;
                          const value = balance.entryType === "payment"
                            ? Number(balance.amount ?? 0).toLocaleString(i18n.language, { style: "currency", currency: "EUR" })
                            : `${Math.floor(minutes / 60) > 0 ? `${Math.floor(minutes / 60)} ${t("balance:hours")} ` : ""}${minutes % 60} ${t("balance:minutes")}`;
                          return <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3 text-sm space-y-1.5 break-words">
                            <div><span className="font-semibold">{t("balance:person")}:</span> {balance.memberName}</div>
                            <div><span className="font-semibold">{balance.entryType === "payment" ? t("balance:payment") : t("balance:work")}:</span> {value}</div>
                            <div><span className="font-semibold">{t("balance:purpose")}:</span> {balance.description}</div>
                            {/* Auch nach Ändern oder Löschen des Postens bleibt dessen Abschlusskontext sichtbar. */}
                            <div className="break-words">
                              <span className="font-semibold">{t("balance:source")}:</span> {t(`balance:${balance.sourceType}`)}
                              {taskLink ? <>{" · "}<Link href={taskLink} title={t("balance:openTask")} className="text-primary underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{balance.sourceLabel || t("balance:openTask")}</Link></> : balance.sourceLabel ? ` · ${balance.sourceLabel}` : ""}
                            </div>
                            {isTaskEntry && typeof balance.completionComment === "string" && balance.completionComment.trim() && (
                              <div className="whitespace-pre-wrap break-words"><span className="font-semibold">{t(balance.sourceType === "milestone" ? "balance:milestoneComment" : "balance:completionComment")}:</span>{" "}{balance.completionComment}</div>
                            )}
                            {completionHistoryLink && <Link href={completionHistoryLink} className="inline-flex max-w-full items-start gap-1 text-primary underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><HistoryIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{t(isShoppingEntry ? "balance:openShoppingCompletionHistory" : "balance:openCompletionHistory")}</span></Link>}
                            {Array.isArray(balance.sourceItems) && balance.sourceItems.length > 0 && <div><span className="font-semibold">{t("balance:items")}:</span> {balance.sourceItems.map((item: { name: string; quantity?: string | null; unit?: string | null }) => `${item.name}${item.quantity ? ` (${formatQuantityDisplay(item.quantity, i18n.language, item.unit)})` : ""}`).join(", ")}</div>}
                          </div>;
                        })()}

                        {isSettlementActivity && <div className="mt-2 space-y-1.5 break-words rounded-md border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
                          <div><span className="font-semibold">{t("balance:settlementPayer")}:</span> {settlementSnapshot.payerMemberName}</div>
                          <div><span className="font-semibold">{t("balance:settlementRecipient")}:</span> {settlementSnapshot.recipientMemberName}</div>
                          <div><span className="font-semibold">{t("balance:amount")}:</span> {settlementValue}</div>
                          {settlementSnapshot.occurredAt && !Number.isNaN(new Date(settlementSnapshot.occurredAt).getTime()) && <div><span className="font-semibold">{t("balance:date")}:</span> {format(new Date(settlementSnapshot.occurredAt), "d. MMMM yyyy", { locale: dateFnsLocale })}</div>}
                          {settlementSnapshot.description && <div className="whitespace-pre-wrap"><span className="font-semibold">{t("balance:settlementComment")}:</span> {settlementSnapshot.description}</div>}
                          <p className="text-xs text-muted-foreground">{t("balance:settlementRecordsHint")}</p>
                        </div>}

                        {activity.action === "completed_batch" && (activity.metadata as any)?.items && (() => {
                          const items = (activity.metadata as any).items as Array<string | { name: string; quantity?: string | null; unit?: string | null; details?: string | null; notes?: string | null }>;
                          const inventoryCount = Number((activity.metadata as any).inventoryCount ?? 0);
                          return <div className="mt-2 rounded-md border border-blue-200 bg-blue-50/60 p-3 text-sm space-y-1.5 break-words">
                            <div><span className="font-semibold">{t("shopping:title")}:</span> {items.map((item) => typeof item === "string" ? item : `${item.name}${item.quantity ? ` (${formatQuantityDisplay(item.quantity, i18n.language, item.unit)})` : ""}`).join(", ")}</div>
                            {items.map((item, index) => {
                              if (typeof item === "string") return null;
                              const details = mergeShoppingDetails(item.details, item.notes);
                              return details ? <div key={index} className="whitespace-pre-wrap break-words"><span className="font-semibold">{item.name} · {t("shopping:fields.details")}:</span>{" "}{details}</div> : null;
                            })}
                            {inventoryCount > 0 && <div><span className="font-semibold">{t("inventory:title")}:</span> {t("history:itemsTransferred", "{{count}} Artikel übernommen", { count: inventoryCount })}</div>}
                          </div>;
                        })()}

                        {activity.activityType === "calendar" && (activity.metadata as any)?.calendar && (() => {
                          const calendar = (activity.metadata as any).calendar;
                          return <div className="mt-2 rounded-md border border-violet-200 bg-violet-50/60 p-3 text-sm space-y-1.5">
                            <div><span className="font-semibold">{t("calendar:title")}:</span> {calendar.title}</div>
                            {calendar.startDate && <div><span className="font-semibold">{t("calendar:date", "Datum")}:</span> {format(new Date(calendar.startDate), "Pp", { locale: dateFnsLocale })}</div>}
                            {calendar.endDate && <div><span className="font-semibold">{t("calendar:endDate", "Ende")}:</span> {format(new Date(calendar.endDate), "Pp", { locale: dateFnsLocale })}</div>}
                            {calendar.description && <div><span className="font-semibold">{t("common:labels.description")}:</span> {calendar.description}</div>}
                            {Array.isArray(calendar.changes) && calendar.changes.length > 0 && <div><span className="font-semibold">{t("history:changes", "Änderungen")}:</span> {calendar.changes.join(", ")}</div>}
                          </div>;
                        })()}

                        {activity.activityType === "project" && (activity.metadata as any)?.project && (() => {
                          const project = (activity.metadata as any).project;
                          return <div className="mt-2 rounded-md border border-indigo-200 bg-indigo-50/60 p-3 text-sm space-y-1.5">
                            <div><span className="font-semibold">{t("projects:title")}:</span> {project.name}</div>
                            {project.status && <div><span className="font-semibold">{t("projects:status", "Status")}:</span> {project.previousStatus ? `${project.previousStatus} → ${project.status}` : project.status}</div>}
                            {project.description && <div><span className="font-semibold">{t("common:labels.description")}:</span> {project.description}</div>}
                            {Array.isArray(project.changes) && project.changes.length > 0 && <div><span className="font-semibold">{t("history:changes", "Änderungen")}:</span> {project.changes.join(", ")}</div>}
                          </div>;
                        })()}

                        {/* Linked Task Badge (for borrow entries linked to a task) */}
                        {activity.activityType === "borrow" && (activity as any).linkedTaskDetails && (() => {
                          const ltd = (activity as any).linkedTaskDetails;
                          return (
                            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent/10 border border-accent/20 text-xs">
                              <Target className="h-3.5 w-3.5 text-accent shrink-0" />
                              <span className="font-medium text-accent">{t("tasks:title", "Aufgabe")}:</span>
                              <span className="text-foreground">{ltd.taskName || ltd.name}</span>
                              {ltd.occurrenceNumber && (
                                <span className="text-muted-foreground">({t("tasks:labels.occurrence", "Termin")} {ltd.occurrenceNumber})</span>
                              )}
                            </div>
                          );
                        })()}

                        {/* Borrow Revoked Details */}
                        {activity.action === "borrow_revoked" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-200 dark:border-red-900">
                              <div className="space-y-1.5">
                                {meta.itemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.itemName}</span>
                                  </div>
                                )}
                                {meta.borrowerName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("borrows:labels.borrower", "Ausleiher")}:</span>
                                    <span className="text-sm">{meta.borrowerName}</span>
                                  </div>
                                )}
                                {meta.startDate && meta.endDate && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("borrows:labels.period", "Zeitraum")}:</span>
                                    <span className="text-sm">
                                      {formatBorrowDate(meta.startDate)} - {formatBorrowDate(meta.endDate)}
                                    </span>
                                  </div>
                                )}
                                {meta.reason && (
                                  <div className="flex items-start gap-2">
                                      <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("common:labels.reason", "Begründung")}:</span>
                                    <span className="text-sm">{meta.reason}</span>
                                  </div>
                                )}
                                {meta.revokedBy && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("borrows:labels.revokedBy", "Widerrufen von")}:</span>
                                    <span className="text-sm">{meta.revokedBy}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Item Added Details */}
                        {activity.action === "item_added" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-indigo-50 dark:bg-indigo-950/30 rounded-lg border border-indigo-200 dark:border-indigo-900">
                              <div className="space-y-1.5">
                                {meta.taskName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">{t("tasks:title", "Aufgabe")}:</span>
                                    <span className="text-sm">{meta.taskName}</span>
                                  </div>
                                )}
                                {meta.occurrenceNumber && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">{t("calendar:labels.occurrence", "Termin")}:</span>
                                    <span className="text-sm">{t("calendar:occurrence", "Termin")} {meta.occurrenceNumber}</span>
                                  </div>
                                )}
                                {meta.inventoryItemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.inventoryItemName}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Item Removed Details */}
                        {activity.action === "item_removed" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-orange-50 dark:bg-orange-950/30 rounded-lg border border-orange-200 dark:border-orange-900">
                              <div className="space-y-1.5">
                                {meta.taskName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">{t("tasks:title", "Aufgabe")}:</span>
                                    <span className="text-sm">{meta.taskName}</span>
                                  </div>
                                )}
                                {meta.occurrenceNumber && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">{t("calendar:labels.occurrence", "Termin")}:</span>
                                    <span className="text-sm">{t("calendar:occurrence", "Termin")} {meta.occurrenceNumber}</span>
                                  </div>
                                )}
                                {meta.inventoryItemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.inventoryItemName}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Borrow Requested Details */}
                        {activity.action === "borrow_requested" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
                              <div className="space-y-1.5">
                                {meta.itemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.itemName}</span>
                                  </div>
                                )}
                                {meta.taskName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{t("tasks:title", "Aufgabe")}:</span>
                                    <span className="text-sm">{meta.taskName}{meta.occurrenceNumber ? ` (${t("calendar:labels.occurrence", "Termin")} ${meta.occurrenceNumber})` : ""}</span>
                                  </div>
                                )}
                                {meta.startDate && meta.endDate && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{t("borrows:labels.period", "Zeitraum")}:</span>
                                    <span className="text-sm">
                                      {formatBorrowDate(meta.startDate)} – {formatBorrowDate(meta.endDate)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Borrow Auto-Approved Details */}
                        {activity.action === "borrow_auto_approved" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-200 dark:border-emerald-900">
                              <div className="space-y-1.5">
                                {meta.itemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.itemName}</span>
                                  </div>
                                )}
                                {meta.taskName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("tasks:title", "Aufgabe")}:</span>
                                    <span className="text-sm">{meta.taskName}{meta.occurrenceNumber ? ` (${t("calendar:labels.occurrence", "Termin")} ${meta.occurrenceNumber})` : ""}</span>
                                  </div>
                                )}
                                {meta.startDate && meta.endDate && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("borrows:labels.period", "Zeitraum")}:</span>
                                    <span className="text-sm">
                                      {formatBorrowDate(meta.startDate)} – {formatBorrowDate(meta.endDate)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Borrow Rejected Details */}
                        {activity.action === "borrow_rejected" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-200 dark:border-red-900">
                              <div className="space-y-1.5">
                                {meta.itemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.itemName}</span>
                                  </div>
                                )}
                                {meta.startDate && meta.endDate && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("borrows:labels.period", "Zeitraum")}:</span>
                                    <span className="text-sm">
                                      {formatBorrowDate(meta.startDate)} – {formatBorrowDate(meta.endDate)}
                                    </span>
                                  </div>
                                )}
                                {meta.rejectedBy && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("borrows:labels.rejectedBy", "Abgelehnt von")}:</span>
                                    <span className="text-sm">{meta.rejectedBy}</span>
                                  </div>
                                )}
                                {meta.responseMessage && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">{t("common:labels.reason", "Begründung")}:</span>
                                    <span className="text-sm">{meta.responseMessage}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Borrow Approved Details */}
                        {activity.action === "borrow_approved" && activity.metadata && (() => {
                          const meta = activity.metadata as any;
                          return (
                            <div className="mt-2 p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-200 dark:border-emerald-900">
                              <div className="space-y-1.5">
                                {meta.itemName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("inventory:labels.item", "Gegenstand")}:</span>
                                    <span className="text-sm">{meta.itemName}</span>
                                  </div>
                                )}
                                {meta.taskName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("tasks:title", "Aufgabe")}:</span>
                                    <span className="text-sm">{meta.taskName} ({t("calendar:labels.occurrence", "Termin")} {meta.occurrenceNumber})</span>
                                  </div>
                                )}
                                {meta.borrowerName && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("borrows:labels.borrower", "Ausleiher")}:</span>
                                    <span className="text-sm">{meta.borrowerName}</span>
                                  </div>
                                )}
                                {meta.startDate && meta.endDate && (
                                  <div className="flex items-start gap-2">
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{t("borrows:labels.period", "Zeitraum")}:</span>
                                    <span className="text-sm">
                                      {formatBorrowDate(meta.startDate)} - {formatBorrowDate(meta.endDate)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Comment */}
                        {activity.comment && (
                          <div className="mt-3 p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-start gap-2">
                              <MessageSquare className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                              <p className="text-sm">{activity.comment}</p>
                            </div>
                          </div>
                        )}

                        {/* Belege ersetzen die allgemeine Fotoanzeige im selben Eintrag. */}
                        {isReceiptActivity && <ReceiptPhotos photos={photoUrls} />}
                        {!isReceiptActivity && photoUrls.length > 0 && (
                          <div className="mt-3">
                            <div className="flex items-center gap-2 mb-2">
                              <ImageIcon className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm text-muted-foreground">
                                {t("history:labels.photoCount", "{{count}} Foto(s)", { count: photoUrls.length })}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                              {photoUrls.map((photo, index) => (
                                <button
                                  key={index}
                                  onClick={() => setSelectedImage(photo.url)}
                                  className="relative aspect-square rounded-lg overflow-hidden border hover:border-primary transition-colors"
                                >
                                  <img
                                    src={photo.url}
                                    alt={photo.filename}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* PDFs */}
                        {(() => {
                          const fileUrls = parseFileUrls(activity);
                          return fileUrls.length > 0 && (
                            <div className="mt-3">
                              <div className="flex items-center gap-2 mb-2">
                                <FileText className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm text-muted-foreground">
                                  {t("history:labels.pdfCount", "{{count}} PDF(s)", { count: fileUrls.length })}
                                </span>
                              </div>
                              <div className="space-y-2">
                                {fileUrls.map((file, index) => (
                                  <a
                                    key={index}
                                    href={file.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2 p-2 rounded-lg border hover:border-primary hover:bg-accent/5 transition-colors"
                                  >
                                    <FileText className="h-5 w-5 text-red-600 shrink-0" />
                                    <span className="text-sm truncate">{file.filename}</span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-6 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1 || isLoading}
            >
              {t("common:actions.back", "Zurück")}
            </Button>

            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    onClick={() => setCurrentPage(pageNum)}
                    disabled={isLoading}
                    className="w-9"
                  >
                    {pageNum}
                  </Button>
                );
              })}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages || isLoading}
            >
              {t("common:actions.next", "Weiter")}
            </Button>

            <span className="text-sm text-muted-foreground">
              {t("common:labels.pageOf", "Seite {{current}} von {{total}}", { current: currentPage, total: totalPages })}
            </span>
          </div>
        )}
      </div>

      {/* Image modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelectedImage(null)}
        >
          <div className="max-w-4xl max-h-[90vh] w-full">
            <img
              src={selectedImage}
              alt={t("common:labels.fullscreen", "Vollbild")}
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
        </div>
      )}
      <BottomNav />
    </AppLayout>
  );
}
