import { useEffect, useId, useMemo, useRef, useState } from "react";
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
} from "../../../shared/balanceEffortDrafts";

export type BalanceEffortDraft = {
  entryType: "payment" | "work";
  amount?: number;
  minutes?: number;
  memberId?: number;
  description: string;
};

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
  disabled = false,
}: BalanceEffortFieldsProps) {
  const { t } = useTranslation(["balance", "common"]);
  const [rows, setRows] = useState<EffortRow[]>([]);
  const nextIdRef = useRef(1);
  const formId = useId();
  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId },
    { enabled: !!householdId }
  );

  useEffect(() => {
    setRows(
      initialExpenseRow
        ? [
            {
              id: 0,
              entryType: "payment",
              memberId,
              description: defaultDescription,
              amountText: "",
              minutesText: "",
            },
          ]
        : []
    );
    nextIdRef.current = 1;
  }, [defaultDescription, memberId, initialExpenseRow]);

  const { efforts, valid } = useMemo(() => {
    // Die unberührte erste Zeile bleibt optional. Jede zusätzliche oder bereits
    // bearbeitete Zeile muss vollständig sein oder bewusst entfernt werden.
    const enteredRows = rows.filter(
      row =>
        !(
          row.id === 0 &&
          row.entryType === "payment" &&
          row.amountText === "" &&
          row.description === defaultDescription &&
          row.memberId === memberId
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
    }));
    const efforts = getValidBalanceEfforts(drafts);
    return {
      efforts,
      valid: efforts.length === drafts.length && efforts.length <= 50,
    };
  }, [rows, defaultDescription, memberId]);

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
                      amountText: "",
                      minutesText: "",
                    })
                  }
                >
                  <SelectTrigger id={`${prefix}-type`} className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="payment">
                      {t("balance:payment")}
                    </SelectItem>
                    <SelectItem value="work">{t("balance:work")}</SelectItem>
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
          </div>
        );
      })}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={rows.length >= 50}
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
          disabled={rows.length >= 50}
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
