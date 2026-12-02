import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Banknote, BriefcaseBusiness, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getValidBalanceEfforts,
  parseBalanceAmount,
  type BalanceEffortDraftInput,
} from "../../../shared/balanceEffortDrafts";
import { PhotoUpload } from "./PhotoUpload";

export type BalanceEffortDraft = BalanceEffortDraftInput;

type EffortRow = Omit<BalanceEffortDraft, "amount" | "minutes"> & {
  id: number;
  amountText: string;
  minutesText: string;
};

interface BalanceEffortFieldsProps {
  householdId: number;
  memberId: number;
  defaultDescription: string;
  onChange: (efforts: BalanceEffortDraft[]) => void;
  onValidityChange?: (valid: boolean) => void;
  initialExpenseRow?: boolean;
  enableReceiptPhotos?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  disabled?: boolean;
}

/** Gemeinsame, optionale Erfassung für Abschlüsse, Zwischenziele und Bilanz. */
export function BalanceEffortFields({
  householdId,
  memberId,
  defaultDescription,
  onChange,
  onValidityChange,
  initialExpenseRow = false,
  enableReceiptPhotos = false,
  onUploadingChange,
  disabled = false,
}: BalanceEffortFieldsProps) {
  const { t } = useTranslation(["balance", "common"]);
  const [rows, setRows] = useState<EffortRow[]>(() =>
    initialExpenseRow
      ? [{
          id: 0,
          entryType: "payment",
          memberId,
          description: defaultDescription,
          amountText: "",
          minutesText: "",
        }]
      : []
  );
  const previousDescriptionRef = useRef(defaultDescription);
  const [uploadingRows, setUploadingRows] = useState<Set<number>>(new Set());
  const uploadingRowsRef = useRef(new Set<number>());
  const mountedRef = useRef(false);
  const callbacksRef = useRef({ onUploadingChange, onValidityChange });
  callbacksRef.current = { onUploadingChange, onValidityChange };
  const nextIdRef = useRef(1);
  const formId = useId();
  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId },
    { enabled: !!householdId }
  );

  useEffect(() => {
    // Ein nachgeladenes Sprachpaket oder aktualisierter Einkaufsname darf
    // bestehende Entwürfe/Uploads nicht zurücksetzen. Dialog-Keys übernehmen
    // den Session-Reset; nur unveränderte Standardzwecke aktualisieren.
    const previous = previousDescriptionRef.current;
    previousDescriptionRef.current = defaultDescription;
    if (previous !== defaultDescription) {
      setRows(current => current.map(row =>
        row.description === previous ? { ...row, description: defaultDescription } : row
      ));
    }
  }, [defaultDescription]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      uploadingRowsRef.current.clear();
      callbacksRef.current.onUploadingChange?.(false);
    };
  }, []);

  const handleUploadingChange = useCallback((id: number, uploading: boolean) => {
    const active = uploadingRowsRef.current;
    const wasUploading = active.size > 0;
    if (uploading) active.add(id);
    else active.delete(id);
    if (!mountedRef.current) return;
    setUploadingRows(new Set(active));
    if (active.size > 0) callbacksRef.current.onValidityChange?.(false);
    if (wasUploading !== (active.size > 0)) {
      callbacksRef.current.onUploadingChange?.(active.size > 0);
    }
  }, []);

  const { efforts, valid } = useMemo(() => {
    // Die unberührte erste Zeile bleibt optional. Jede zusätzliche oder bereits
    // bearbeitete Zeile muss vollständig sein oder bewusst entfernt werden.
    const enteredRows = rows.filter(
      row =>
        !(
          row.id === 0 &&
          row.entryType === "payment" &&
          row.amountText === "" &&
          row.minutesText === "" &&
          row.description === defaultDescription &&
          row.memberId === memberId &&
          !row.photoUrls?.length &&
          !uploadingRows.has(row.id)
        )
    );
    const drafts = enteredRows.map(row => ({
      entryType: row.entryType,
      memberId: row.memberId,
      description: row.description,
      amount:
        row.entryType === "payment"
          ? parseBalanceAmount(row.amountText)
          : undefined,
      minutes:
        row.entryType === "work" && row.minutesText.trim()
          ? Number(row.minutesText)
          : undefined,
      photoUrls: row.photoUrls?.length ? row.photoUrls : undefined,
    }));
    const efforts = getValidBalanceEfforts(drafts);
    return {
      efforts,
      // Ungültige Zeilen samt Belegen bleiben sichtbar und blockieren den
      // gesamten Abschluss statt mit ihren Fotos still verworfen zu werden.
      valid: efforts.length === drafts.length && efforts.length <= 50 && uploadingRows.size === 0,
    };
  }, [rows, defaultDescription, memberId, uploadingRows]);

  useEffect(() => {
    onChange(efforts);
    onValidityChange?.(valid);
  }, [efforts, valid, onChange, onValidityChange]);
  const activeMembers = members.filter(candidate => candidate.isActive);
  const addRow = (entryType: BalanceEffortDraft["entryType"]) =>
    setRows(current => [
      ...current,
      {
        id: nextIdRef.current++,
        entryType,
        memberId,
        description: defaultDescription,
        amountText: "",
        minutesText: "",
      },
    ]);
  const updateRow = (id: number, patch: Partial<EffortRow>) =>
    setRows(current =>
      current.map(row => (row.id === id ? { ...row, ...patch } : row))
    );

  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 rounded-lg border bg-muted/30 p-3 space-y-3"
    >
      <div>
        <p className="text-sm font-medium">
          {t(
            initialExpenseRow
              ? "balance:completionExpenses"
              : "balance:effortTitle"
          )}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t(
            initialExpenseRow
              ? "balance:completionExpensesHint"
              : "balance:multipleEffortsHint"
          )}
        </p>
      </div>
      {rows.map((row, index) => {
        const prefix = `${formId}-balance-effort-${row.id}`;
        return (
          <div
            key={row.id}
            className="rounded-md border bg-background p-3 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium">
                {t("balance:effortNumber", { number: index + 1 })}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive"
                disabled={disabled || uploadingRows.has(row.id)}
                onClick={() =>
                  setRows(current =>
                    current.filter(candidate => candidate.id !== row.id)
                  )
                }
                aria-label={t("balance:removeEffort")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-member`}>
                  {t("balance:person")}
                </Label>
                <Select
                  disabled={disabled}
                  value={String(row.memberId ?? memberId)}
                  onValueChange={value =>
                    updateRow(row.id, { memberId: Number(value) })
                  }
                >
                  <SelectTrigger id={`${prefix}-member`} className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activeMembers.map(candidate => (
                      <SelectItem
                        key={candidate.id}
                        value={String(candidate.id)}
                        disabled={disabled}
                      >
                        {candidate.memberName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${prefix}-type`}>
                  {t("balance:effortType")}
                </Label>
                <Select
                  disabled={disabled}
                  value={row.entryType}
                  onValueChange={(value: "payment" | "work") =>
                    updateRow(row.id, {
                      entryType: value,
                    })
                  }
                >
                  <SelectTrigger id={`${prefix}-type`} className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="payment" disabled={disabled}>
                      {t("balance:payment")}
                    </SelectItem>
                    <SelectItem value="work" disabled={disabled}>{t("balance:work")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${prefix}-value`}>
                {t(
                  row.entryType === "payment"
                    ? "balance:amount"
                    : "balance:workMinutes"
                )}
              </Label>
              {row.entryType === "payment" ? (
                <Input
                  id={`${prefix}-value`}
                  className="h-9"
                  inputMode="decimal"
                  value={row.amountText}
                  onChange={event =>
                    updateRow(row.id, { amountText: event.target.value })
                  }
                  placeholder="0,00"
                />
              ) : (
                <Input
                  id={`${prefix}-value`}
                  className="h-9"
                  inputMode="numeric"
                  type="number"
                  min="1"
                  max="1440"
                  step="1"
                  value={row.minutesText}
                  onChange={event =>
                    updateRow(row.id, { minutesText: event.target.value })
                  }
                />
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${prefix}-purpose`}>
                {t("balance:purpose")}
              </Label>
              <Input
                id={`${prefix}-purpose`}
                className="h-9"
                maxLength={2000}
                value={row.description}
                onChange={event =>
                  updateRow(row.id, { description: event.target.value })
                }
              />
            </div>
            {enableReceiptPhotos && (
              <div className="space-y-2">
                <Label>{t("balance:receiptPhotos")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("balance:receiptPhotosHint")}
                </p>
                <PhotoUpload
                  photos={row.photoUrls ?? []}
                  onPhotosChange={photoUrls => updateRow(row.id, { photoUrls })}
                  onUploadingChange={uploading => handleUploadingChange(row.id, uploading)}
                  disabled={disabled}
                  maxPhotos={5}
                  fileTypeLabel={t("balance:receiptPhoto")}
                />
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || rows.length >= 50}
          className="h-auto min-h-9 gap-2 whitespace-normal"
          onClick={() => addRow("payment")}
        >
          <Plus className="h-4 w-4 shrink-0" />
          <Banknote className="h-4 w-4 shrink-0" />
          {t("balance:addPayment")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || rows.length >= 50}
          className="h-auto min-h-9 gap-2 whitespace-normal"
          onClick={() => addRow("work")}
        >
          <Plus className="h-4 w-4 shrink-0" />
          <BriefcaseBusiness className="h-4 w-4 shrink-0" />
          {t("balance:addWork")}
        </Button>
      </div>
      {!valid && (
        <p role="alert" className="text-xs text-destructive">
          {t("balance:incompleteEfforts")}
        </p>
      )}
    </fieldset>
  );
}
