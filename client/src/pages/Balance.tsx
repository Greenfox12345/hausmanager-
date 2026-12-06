import { useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { ArrowLeft, Banknote, BriefcaseBusiness, ChevronLeft, HandCoins, History as HistoryIcon, Pencil, Plus, Scale, Trash2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { canModifyBalanceEntry } from "../../../shared/balanceRules";
import { getValidBalanceEfforts, type BalanceEffortDraftInput } from "../../../shared/balanceEffortDrafts";
import { getBalanceTaskLink } from "../../../shared/balanceTaskContext";
import { getDateFnsLocaleSync } from "@/lib/i18n";
import { BalanceEffortFields } from "@/components/BalanceEffortFields";
import { ReceiptPhotos } from "@/components/ReceiptPhotos";
import { BalanceSettlementDialog, type SettlementDialogDraft } from "@/components/BalanceSettlementDialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

type EntryType = "payment" | "work";

function minutesLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours > 0 ? `${hours} Std. ` : ""}${rest} Min.`;
}

export default function Balance() {
  const { t, i18n } = useTranslation(["balance", "common"]);
  const dateFnsLocale = getDateFnsLocaleSync(i18n.language);
  const [, setLocation] = useLocation();
  const { household, member } = useCompatAuth();
  const utils = trpc.useUtils();
  const householdId = household?.householdId ?? 0;
  const memberId = member?.memberId ?? 0;
  const [createOpen, setCreateOpen] = useState(false);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any | null>(null);
  const [entryType, setEntryType] = useState<EntryType>("payment");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [amount, setAmount] = useState("");
  const [minutes, setMinutes] = useState("");
  const [description, setDescription] = useState("");
  const [occurredDate, setOccurredDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [manualEfforts, setManualEfforts] = useState<BalanceEffortDraftInput[]>([]);
  const [recordDraft, setRecordDraft] = useState<(SettlementDialogDraft & { session: number }) | null>(null);
  const dialogSequence = useRef(0);
  const [removingSettlementId, setRemovingSettlementId] = useState<number | null>(null);
  const [removingSettlement, setRemovingSettlement] = useState(false);
  const removingRef = useRef(false);
  const [removeSettlementError, setRemoveSettlementError] = useState("");

  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId },
    { enabled: !!householdId },
  );
  const { data: summary = [] } = trpc.balance.summary.useQuery(
    { householdId, memberId },
    { enabled: !!householdId && !!memberId },
  );
  const { data: entries = [] } = trpc.balance.list.useQuery(
    { householdId, memberId },
    { enabled: !!householdId && !!memberId },
  );
  const { data: settlement, isError: suggestionsError } = trpc.balance.settlementSuggestions.useQuery(
    { householdId, memberId },
    { enabled: !!householdId && !!memberId },
  );
  const { data: settlementRecords = [], isError: settlementRecordsError, isLoading: settlementsLoading } = trpc.balance.settlements.useQuery(
    { householdId, memberId },
    { enabled: !!householdId && !!memberId },
  );

  const activeMembers = useMemo(() => members.filter((candidate: any) => candidate.isActive), [members]);
  const invalidateBalance = async () => {
    await Promise.all([
      utils.balance.list.invalidate({ householdId, memberId }),
      utils.balance.summary.invalidate({ householdId, memberId }),
      utils.balance.settlementSuggestions.invalidate({ householdId, memberId }),
    ]);
  };
  const createMutation = trpc.balance.create.useMutation();
  const updateMutation = trpc.balance.update.useMutation({
    onSuccess: async () => {
      await invalidateBalance();
      setEditingEntry(null);
      resetForm();
      toast.success(t("balance:entryUpdated"));
    },
    onError: (error) => toast.error(error.message),
  });
  const deleteMutation = trpc.balance.remove.useMutation({
    onSuccess: async () => {
      await invalidateBalance();
      toast.success(t("balance:entryDeleted"));
    },
    onError: (error) => toast.error(error.message),
  });
  const removeSettlementMutation = trpc.balance.removeSettlement.useMutation();
  const refreshSettlements = async () => {
    const results = await Promise.allSettled([
      utils.balance.settlements.invalidate({ householdId, memberId }, undefined, { throwOnError: true }),
      utils.balance.settlementSuggestions.invalidate({ householdId, memberId }, undefined, { throwOnError: true }),
      utils.household.getActivityHistory.invalidate(),
      utils.activities.invalidate(),
    ]);
    if (results.some(result => result.status === "rejected")) throw new Error("Anzeige konnte nicht aktualisiert werden.");
  };
  const openRecordSettlement = (targetMemberId: number) => {
    const validSuggestions = settlement?.suggestions.filter(suggestion =>
      (suggestion.payerMemberId === targetMemberId || suggestion.recipientMemberId === targetMemberId) &&
      activeMembers.some(candidate => candidate.id === suggestion.payerMemberId) &&
      activeMembers.some(candidate => candidate.id === suggestion.recipientMemberId)
    ) ?? [];
    const suggestion = validSuggestions.find(candidate => candidate.payerMemberId === memberId || candidate.recipientMemberId === memberId) ?? validSuggestions[0];
    const other = activeMembers.find(candidate => candidate.id !== targetMemberId);
    if (!other) return;
    setRecordDraft({
      session: ++dialogSequence.current,
      payerMemberId: suggestion?.payerMemberId ?? (targetMemberId === memberId ? memberId : activeMembers.some(candidate => candidate.id === memberId) ? memberId : other.id),
      recipientMemberId: suggestion?.recipientMemberId ?? (targetMemberId === memberId ? other.id : targetMemberId),
      amountCents: suggestion?.amountCents,
    });
  };
  const confirmRemoveSettlement = async () => {
    if (removingRef.current || removingSettlementId === null) return;
    removingRef.current = true;
    setRemovingSettlement(true);
    setRemoveSettlementError("");
    try {
      await removeSettlementMutation.mutateAsync({ householdId, editorMemberId: memberId, settlementId: removingSettlementId });
    } catch {
      setRemoveSettlementError(t("balance:settlementRemoveFailed"));
      removingRef.current = false;
      setRemovingSettlement(false);
      return;
    }
    toast.success(t("balance:settlementRemoved"));
    try { await refreshSettlements(); } catch { toast.warning(t("balance:settlementRefreshFailed")); }
    setRemovingSettlementId(null);
    removingRef.current = false;
    setRemovingSettlement(false);
  };

  const resetForm = () => {
    setEntryType("payment");
    // Der Dialog startet immer mit der aktuell angemeldeten Person. Falls der
    // Haushalt die Auswahl freigibt, kann sie im sichtbaren Auswahlfeld geändert werden.
    setSelectedMemberId(String(memberId));
    setAmount("");
    setMinutes("");
    setDescription("");
    setOccurredDate(format(new Date(), "yyyy-MM-dd"));
    setManualEfforts([]);
  };
  const openCreate = () => {
    resetForm();
    setCreateOpen(true);
  };
  const openEdit = (entry: any) => {
    setEditingEntry(entry);
    setEntryType(entry.entryType);
    setSelectedMemberId(String(entry.memberId));
    setAmount(entry.amount ? String(entry.amount) : "");
    setMinutes(entry.minutes ? String(entry.minutes) : "");
    setDescription(entry.description);
    setOccurredDate(format(new Date(entry.occurredAt), "yyyy-MM-dd"));
  };
  const selectedEntryMemberId = Number(selectedMemberId || memberId);
  const submit = async () => {
    if (!editingEntry) {
      const validEfforts = getValidBalanceEfforts(manualEfforts);
      if (validEfforts.length === 0) return toast.error(t("balance:requiredEffort"));
      try {
        await Promise.all(validEfforts.map((effort) => createMutation.mutateAsync({
          householdId,
          recordedByMemberId: memberId,
          memberId: effort.memberId,
          entryType: effort.entryType,
          amount: effort.amount,
          minutes: effort.minutes,
          description: effort.description,
          sourceType: "manual",
          occurredAt: new Date(`${occurredDate}T12:00:00`),
        })));
        await invalidateBalance();
        setCreateOpen(false);
        resetForm();
        toast.success(t("balance:entryCreated"));
      } catch (error: any) {
        toast.error(error.message ?? t("common:error"));
      }
      return;
    }

    if (!description.trim()) return toast.error(t("balance:requiredPurpose"));
    const values = {
      householdId,
      memberId: selectedEntryMemberId,
      entryType,
      amount: entryType === "payment" ? Number(amount.replace(",", ".")) : undefined,
      minutes: entryType === "work" ? Number(minutes) : undefined,
      description: description.trim(),
      occurredAt: new Date(`${occurredDate}T12:00:00`),
    };
    updateMutation.mutate({ ...values, entryId: editingEntry.id, editorMemberId: memberId });
  };

  if (!householdId || !memberId) {
    return <AppLayout><div className="container py-8 text-muted-foreground">{t("common:household.select")}</div></AppLayout>;
  }

  const renderForm = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={entryType === "payment" ? "default" : "outline"} onClick={() => setEntryType("payment")} className="gap-2"><Banknote className="h-4 w-4" /> {t("balance:payment")}</Button>
        <Button type="button" variant={entryType === "work" ? "default" : "outline"} onClick={() => setEntryType("work")} className="gap-2"><BriefcaseBusiness className="h-4 w-4" /> {t("balance:work")}</Button>
      </div>
      <div className="space-y-2">
        <Label>{t("balance:who", { action: t(entryType === "payment" ? "balance:paidAction" : "balance:workedAction") })}</Label>
        <Select value={selectedMemberId || String(memberId)} onValueChange={setSelectedMemberId}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{activeMembers.map((candidate: any) => <SelectItem key={candidate.id} value={String(candidate.id)}>{candidate.memberName}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {entryType === "payment" ? (
        <div className="space-y-2"><Label htmlFor="balance-amount">{t("balance:amount")}</Label><Input id="balance-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="24,50" /></div>
      ) : (
        <div className="space-y-2"><Label htmlFor="balance-minutes">{t("balance:workMinutes")}</Label><Input id="balance-minutes" inputMode="numeric" type="number" min="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder="90" /></div>
      )}
      <div className="space-y-2"><Label htmlFor="balance-description">{t("balance:purpose")}</Label><Textarea id="balance-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} /></div>
    </div>
  );

  const formatSettlementAmount = (amountCents: number) => (
    (amountCents / 100).toLocaleString(i18n.language, { style: "currency", currency: "EUR" })
  );

  return (
    <AppLayout>
      <div className="container max-w-3xl py-6 pb-24 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => setLocation("/")}><ChevronLeft className="h-5 w-5" /></Button><div><h1 className="text-2xl font-bold flex items-center gap-2"><Scale className="h-6 w-6" aria-hidden="true" /> {t("balance:title")}</h1><p className="text-sm text-muted-foreground">{t("balance:subtitle")}</p></div></div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button variant="outline" onClick={() => setSettlementOpen(true)} className="gap-2"><HandCoins className="h-4 w-4" /> {t("balance:settlementSuggestions")}</Button>
            <Button onClick={openCreate} className="gap-2"><Plus className="h-4 w-4" /> {t("balance:addEffort")}</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {summary.map((total: any) => {
            const incoming = settlement?.suggestions.filter(suggestion => suggestion.recipientMemberId === total.memberId).reduce((sum, suggestion) => sum + suggestion.amountCents, 0) ?? 0;
            const outgoing = settlement?.suggestions.filter(suggestion => suggestion.payerMemberId === total.memberId).reduce((sum, suggestion) => sum + suggestion.amountCents, 0) ?? 0;
            const isActive = activeMembers.some(candidate => candidate.id === total.memberId);
            return <Card key={total.memberId}><CardContent className="pt-5">
              <p className="font-semibold break-words">{total.memberName}</p>
              <div className="flex justify-between gap-3 mt-3 text-sm"><span className="text-muted-foreground">{t("balance:paid")}</span><strong>{Number(total.payments).toLocaleString(i18n.language, { style: "currency", currency: "EUR" })}</strong></div>
              <div className="flex justify-between gap-3 mt-1 text-sm"><span className="text-muted-foreground">{t("balance:worked")}</span><strong>{minutesLabel(total.workMinutes)}</strong></div>
              {isActive && settlement && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
                <span className="text-muted-foreground">{t(incoming > 0 ? "balance:settlementOpenCredit" : outgoing > 0 ? "balance:settlementOpenDebt" : "balance:settlementBalanced")}</span>
                {(incoming > 0 || outgoing > 0) && <strong className={incoming > 0 ? "text-emerald-700" : "text-amber-700"}>{formatSettlementAmount(incoming || outgoing)}</strong>}
              </div>}
              {isActive ? <Button variant="outline" className="mt-3 w-full gap-2" onClick={() => openRecordSettlement(total.memberId)} disabled={activeMembers.length < 2 || suggestionsError || !settlement || settlementRecordsError} aria-label={t("balance:settlePerson", { name: total.memberName })} title={activeMembers.length < 2 ? t("balance:settlementNotEnoughMembers") : undefined}><HandCoins className="h-4 w-4 shrink-0" aria-hidden="true" />{t("balance:settle")}</Button> : <p className="mt-3 text-xs text-muted-foreground">{t("balance:settlementInactiveMember")}</p>}
            </CardContent></Card>;
          })}
        </div>
        {(suggestionsError || settlementRecordsError) && <p role="alert" className="text-sm text-destructive">{t("balance:settlementLoadFailed")}</p>}

        <Card>
          <CardHeader><CardTitle className="text-lg">{t("balance:entries")}</CardTitle><CardDescription>{t("balance:editWindow")}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {entries.length === 0 ? <p className="text-sm text-muted-foreground py-4">{t("balance:noEntries")}</p> : entries.map((entry: any) => {
              const canEdit = entry.recordedByMemberId === memberId && canModifyBalanceEntry(entry.createdAt);
              const taskLink = getBalanceTaskLink(entry);
              const isTaskEntry = entry.sourceType === "task" || entry.sourceType === "milestone";
              const isShoppingEntry = entry.sourceType === "shopping";
              const completionHistoryLink = (isTaskEntry || isShoppingEntry) && Number.isInteger(entry.sourceActivityId) && entry.sourceActivityId > 0
                ? `/history?activityId=${entry.sourceActivityId}`
                : null;
              return (
                <div key={entry.id} className="flex gap-3 py-3 border-b last:border-0">
                  <div className={`mt-0.5 h-9 w-9 shrink-0 rounded-full grid place-items-center ${entry.entryType === "payment" ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-sky-700"}`}>
                    {entry.entryType === "payment" ? <Banknote className="h-4 w-4" /> : <BriefcaseBusiness className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <p className="font-medium">{entry.memberName}</p>
                      <p className="font-semibold">{entry.entryType === "payment" ? Number(entry.amount).toLocaleString(i18n.language, { style: "currency", currency: "EUR" }) : minutesLabel(Number(entry.minutes))}</p>
                    </div>
                    <p className="text-sm mt-0.5 break-words">{entry.description}</p>
                    {/* Aufgabenname und Kommentar stammen vom konkreten Abschluss, nicht vom Aufwandszweck. */}
                    {isTaskEntry && (entry.sourceLabel || taskLink) && (
                      <p className="text-sm mt-1 break-words">
                        <span className="font-medium">{t("balance:task")}:</span>{" "}
                        {taskLink ? (
                          <Link href={taskLink} title={t("balance:openTask")} className="text-primary underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            {entry.sourceLabel || t("balance:openTask")}
                          </Link>
                        ) : entry.sourceLabel}
                      </p>
                    )}
                    {/* Einkaufsartikel sind eine Momentaufnahme, kein Link auf entfernte Listeneinträge. */}
                    {isShoppingEntry && entry.sourceLabel && (
                      <p className="text-sm mt-1 break-words">
                        <span className="font-medium">{t("balance:shopping")}:</span>{" "}{entry.sourceLabel}
                      </p>
                    )}
                    {isTaskEntry && entry.completionComment?.trim() && (
                      <p className="text-sm mt-1 whitespace-pre-wrap break-words">
                        <span className="font-medium">{t(entry.sourceType === "milestone" ? "balance:milestoneComment" : "balance:completionComment")}:</span>{" "}
                        {entry.completionComment}
                      </p>
                    )}
                    {completionHistoryLink && (
                      <Link href={completionHistoryLink} className="mt-1 inline-flex max-w-full items-start gap-1 text-xs text-primary underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <HistoryIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{t(isShoppingEntry ? "balance:openShoppingCompletionHistory" : "balance:openCompletionHistory")}</span>
                      </Link>
                    )}
                    <ReceiptPhotos photos={entry.photoUrls} />
                    <p className="text-xs text-muted-foreground mt-1">{format(new Date(entry.occurredAt), "d. MMMM yyyy", { locale: dateFnsLocale })}{entry.sourceType !== "manual" ? ` · ${t(`balance:${entry.sourceType}`)}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    {/* Der Bilanz-Verlauf bleibt unabhängig vom Abschluss-Verlauf erreichbar. */}
                    {entry.historyActivityId && <Button variant="ghost" size="icon" onClick={() => setLocation(`/history?activityId=${entry.historyActivityId}`)} aria-label={t("balance:viewHistory")}><HistoryIcon className="h-4 w-4" /></Button>}
                    {canEdit && <><Button variant="ghost" size="icon" onClick={() => openEdit(entry)} aria-label={t("balance:edit")}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => window.confirm(t("balance:deleteConfirm")) && deleteMutation.mutate({ householdId, entryId: entry.id, editorMemberId: memberId })} aria-label={t("common:delete")}><Trash2 className="h-4 w-4" /></Button></>}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">{t("balance:settlementRecords")}</CardTitle><CardDescription>{t("balance:settlementRecordsHint")}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {settlementsLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted" /> : settlementRecordsError ? <p role="alert" className="text-sm text-destructive">{t("balance:settlementLoadFailed")}</p> : settlementRecords.length === 0 ? <p className="text-sm text-muted-foreground py-4">{t("balance:settlementRecordsEmpty")}</p> : settlementRecords.map(record => <div key={record.id} className="flex gap-3 border-b py-3 last:border-0">
              <HandCoins className="mt-1 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap justify-between gap-2"><p className="font-medium break-words">{t("balance:settlementPaidFromTo", { payer: record.payerMemberName, recipient: record.recipientMemberName })}</p><strong>{Number(record.amount).toLocaleString(i18n.language, { style: "currency", currency: "EUR" })}</strong></div>
                {record.description && <p className="whitespace-pre-wrap break-words text-sm">{record.description}</p>}
                <p className="text-xs text-muted-foreground">{format(new Date(record.occurredAt), "d. MMMM yyyy", { locale: dateFnsLocale })}</p>
                {record.historyActivityId && <Link href={`/history?activityId=${record.historyActivityId}`} className="inline-flex items-start gap-1 rounded-sm text-xs text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><HistoryIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span>{t("balance:viewHistory")}</span></Link>}
              </div>
              {record.recordedByMemberId === memberId && canModifyBalanceEntry(record.createdAt) && <Button variant="ghost" size="icon" className="shrink-0 text-destructive" aria-label={t("balance:settlementRemove")} onClick={() => { setRemoveSettlementError(""); setRemovingSettlementId(record.id); }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>}
            </div>)}
          </CardContent>
        </Card>
      </div>
      <Dialog open={createOpen || !!editingEntry} onOpenChange={(open) => { if (!open) { setCreateOpen(false); setEditingEntry(null); } }}>
      <DialogContent className="max-w-md"><DialogHeader><DialogTitle>{editingEntry ? t("balance:edit") : t("balance:create")}</DialogTitle><DialogDescription>{editingEntry ? t("balance:separateHint") : t("balance:multipleEffortsHint")}</DialogDescription></DialogHeader>{editingEntry ? renderForm() : <BalanceEffortFields householdId={householdId} memberId={memberId} defaultDescription="" onChange={setManualEfforts} />}<div className="space-y-2"><Label htmlFor="balance-date">{t("balance:date")}</Label><Input id="balance-date" type="date" value={occurredDate} onChange={(event) => setOccurredDate(event.target.value)} /></div><DialogFooter><Button variant="outline" onClick={() => { setCreateOpen(false); setEditingEntry(null); resetForm(); }}>{t("balance:cancel")}</Button><Button onClick={submit} disabled={createMutation.isPending || updateMutation.isPending}>{editingEntry ? t("balance:save") : t("balance:record")}</Button></DialogFooter></DialogContent>
      </Dialog>
      <Dialog open={settlementOpen} onOpenChange={setSettlementOpen}>
        <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><HandCoins className="h-5 w-5" /> {t("balance:settlementTitle")}</DialogTitle>
            <DialogDescription>{t("balance:settlementDescription")}</DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">{t("balance:settlementActiveScopeHint")}</p>
          {!settlement ? <div className="h-24 animate-pulse rounded-lg bg-muted" /> : (
            <div className="space-y-3">
              <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-1">
                <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">{t("balance:settlementTotalPayments")}</span><strong>{formatSettlementAmount(settlement.totalPaymentCents)}</strong></div>
                <p className="text-xs text-muted-foreground">{t("balance:settlementParticipants", { count: settlement.participantCount })}</p>
              </div>
              {settlement.participantCount < 2 ? (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t("balance:settlementNotEnoughMembers")}</p>
              ) : settlement.totalPaymentCents === 0 && settlement.suggestions.length === 0 ? (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t("balance:settlementNoPayments")}</p>
              ) : settlement.suggestions.length === 0 ? (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t("balance:settlementAlreadyBalanced")}</p>
              ) : (
                <div className="space-y-2">
                  {settlement.suggestions.map((suggestion) => (
                    <div key={`${suggestion.payerMemberId}-${suggestion.recipientMemberId}`} className="rounded-lg border bg-card p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{t("balance:settlementFromTo", { payer: suggestion.payerMemberName, recipient: suggestion.recipientMemberName })}</p>
                        <strong className="text-emerald-700">{formatSettlementAmount(suggestion.amountCents)}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter><Button onClick={() => setSettlementOpen(false)}>{t("balance:settlementClose")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {recordDraft && <BalanceSettlementDialog key={recordDraft.session} householdId={householdId} memberId={memberId} members={activeMembers} initial={recordDraft} onClose={() => setRecordDraft(null)} onSaved={refreshSettlements} />}
      <AlertDialog open={removingSettlementId !== null} onOpenChange={open => { if (!open && !removingRef.current) setRemovingSettlementId(null); }}>
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
          <AlertDialogHeader><AlertDialogTitle>{t("balance:settlementRemoveTitle")}</AlertDialogTitle><AlertDialogDescription>{t("balance:settlementRemoveHint")}</AlertDialogDescription></AlertDialogHeader>
          {removeSettlementError && <p role="alert" className="text-sm text-destructive">{removeSettlementError}</p>}
          <AlertDialogFooter><AlertDialogCancel disabled={removingSettlement}>{t("balance:cancel")}</AlertDialogCancel><Button variant="destructive" onClick={confirmRemoveSettlement} disabled={removingSettlement}>{t("balance:settlementRemove")}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <BottomNav />
    </AppLayout>
  );
}
