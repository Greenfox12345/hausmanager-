import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { HandCoins } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export type SettlementMemberOption = { id: number; memberName: string };
export type SettlementDialogDraft = {
  payerMemberId: number;
  recipientMemberId: number;
  amountCents?: number;
};

/** Nur Werte eines einzelnen geöffneten Dialogs; Refetches überschreiben keine Eingaben. */
export function BalanceSettlementDialog({ householdId, memberId, members, initial, onClose, onSaved }: {
  householdId: number;
  memberId: number;
  members: SettlementMemberOption[];
  initial: SettlementDialogDraft;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation(["balance", "common"]);
  const [payer, setPayer] = useState(String(initial.payerMemberId));
  const [recipient, setRecipient] = useState(String(initial.recipientMemberId));
  const [amount, setAmount] = useState(initial.amountCents ? (initial.amountCents / 100).toLocaleString(i18n.language, { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2, numberingSystem: "latn" }) : "");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  // Eine Dialoginstanz behält ihre UUID auch nach Eingabekorrekturen. Bei verlorener
  // Antwort verhindert der Server so eine zweite Zahlung mit verändertem Betrag.
  const requestId = useRef<string | null>(null);
  const mutation = trpc.balance.createSettlement.useMutation();

  const close = () => { if (!submitting.current) onClose(); };
  const submit = async () => {
    if (submitting.current) return;
    setError("");
    const validMember = (id: string) => members.some(member => member.id === Number(id));
    if (payer === recipient || !validMember(payer) || !validMember(recipient)) {
      setError(t("balance:settlementNeedsDifferentMembers"));
      return;
    }
    const normalizedAmount = amount.trim().replace(",", ".");
    const numericAmount = Number(normalizedAmount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalizedAmount) || !Number.isFinite(numericAmount) || numericAmount < 0.01 || numericAmount > 9999999) {
      setError(t("balance:settlementInvalidAmount"));
      return;
    }
    const occurredAt = new Date(`${date}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(occurredAt.getTime()) || format(occurredAt, "yyyy-MM-dd") !== date) {
      setError(t("balance:settlementInvalidDate"));
      return;
    }
    if (comment.trim().length > 2000) {
      setError(t("balance:settlementCommentTooLong"));
      return;
    }
    const values = { householdId, recordedByMemberId: memberId, payerMemberId: Number(payer), recipientMemberId: Number(recipient), amount: numericAmount, description: comment.trim(), occurredAt };
    if (!requestId.current) requestId.current = crypto.randomUUID();
    submitting.current = true;
    setBusy(true);
    try {
      await mutation.mutateAsync({ ...values, requestId: requestId.current });
    } catch (failure) {
      // Die konkrete serverseitige Fehlermeldung kann in der Haushaltssprache sein.
      // Im Dialog bleibt die Meldung deshalb verlässlich in der gewählten UI-Sprache.
      const code = (failure as { data?: { code?: string } })?.data?.code;
      setError(t(code === "CONFLICT" ? "balance:settlementRequestConflict" : "balance:settlementRecordFailed"));
      // Bei verlorener Antwort könnte die Zahlung trotzdem gespeichert sein.
      // Neu lesen schützt auch das spätere Schließen und Wiederöffnen des Dialogs.
      try { await onSaved(); } catch { /* Der Entwurf bleibt bei Lesefehlern erhalten. */ }
      submitting.current = false;
      setBusy(false);
      return;
    }
    toast.success(t("balance:settlementRecorded"));
    // Ein fehlgeschlagener Refetch darf eine bereits gespeicherte Zahlung nicht
    // als Speicherfehler darstellen oder einen erneuten Buchungsversuch anbieten.
    try { await onSaved(); }
    catch { toast.warning(t("balance:settlementRefreshFailed")); }
    submitting.current = false;
    onClose();
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent showCloseButton={false} className="flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md" onEscapeKeyDown={event => { if (submitting.current) event.preventDefault(); }} onInteractOutside={event => { if (submitting.current) event.preventDefault(); }}>
        <DialogHeader className="shrink-0 px-6 pb-4 pt-6">
          <DialogTitle className="flex items-center gap-2"><HandCoins className="h-5 w-5 shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{t("balance:recordSettlementTitle")}</span></DialogTitle>
          <DialogDescription>{t("balance:recordSettlementHint")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto px-6 pb-4">
          <fieldset disabled={busy} className="space-y-4" aria-busy={busy}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settlement-payer">{t("balance:settlementPayer")}</Label>
                <Select value={payer} onValueChange={value => { setPayer(value); if (value === recipient) setRecipient(String(members.find(member => String(member.id) !== value)?.id ?? "")); }} disabled={busy}>
                  <SelectTrigger id="settlement-payer" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{members.map(member => <SelectItem key={member.id} value={String(member.id)}>{member.memberName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="settlement-recipient">{t("balance:settlementRecipient")}</Label>
                <Select value={recipient} onValueChange={setRecipient} disabled={busy}>
                  <SelectTrigger id="settlement-recipient" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{members.filter(member => String(member.id) !== payer).map(member => <SelectItem key={member.id} value={String(member.id)}>{member.memberName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="settlement-amount">{t("balance:amount")}</Label>
              <Input id="settlement-amount" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder="24,50" aria-describedby="settlement-prefill-hint" />
              <p id="settlement-prefill-hint" className="text-xs text-muted-foreground">{t(initial.amountCents ? "balance:settlementPrefillHint" : "balance:settlementNoSuggestionHint")}</p>
            </div>
            <div className="space-y-2"><Label htmlFor="settlement-date">{t("balance:date")}</Label><Input id="settlement-date" type="date" value={date} onChange={event => setDate(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="settlement-comment">{t("balance:settlementComment")}</Label><Textarea id="settlement-comment" rows={3} maxLength={2000} value={comment} onChange={event => setComment(event.target.value)} /></div>
          </fieldset>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="shrink-0 border-t px-6 py-4">
          <Button variant="outline" onClick={close} disabled={busy}>{t("balance:cancel")}</Button>
          <Button onClick={submit} disabled={busy}>{t(busy ? "balance:settlementSaving" : "balance:settlementSubmit")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
