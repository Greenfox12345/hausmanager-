/**
 * Berechnet unverbindliche Ausgleichszahlungen ausschließlich aus Geldzahlungen.
 * Arbeitszeiten werden bewusst nicht in Euro umgerechnet. Damit werden keine
 * stillen Annahmen über einen Stundenlohn getroffen.
 */
export type BalanceSettlementEntry = {
  memberId: number;
  entryType: "payment" | "work";
  amount?: unknown;
};

export type BalanceSettlementMember = {
  id: number;
  memberName: string;
  isActive?: boolean;
};

export type BalanceSettlementTransfer = {
  payerMemberId: number;
  recipientMemberId: number;
  amount: unknown;
  deletedAt?: Date | string | null;
};

export type BalanceSettlementSuggestion = {
  payerMemberId: number;
  payerMemberName: string;
  recipientMemberId: number;
  recipientMemberName: string;
  amountCents: number;
};

export type BalanceSettlementResult = {
  /** Gesamte erfasste Geldzahlungen, centgenau. */
  totalPaymentCents: number;
  /** Aktive Mitglieder, auf die die Zahlungen gleichmäßig verteilt werden. */
  participantCount: number;
  suggestions: BalanceSettlementSuggestion[];
};

function toPositiveCents(amount: unknown): number {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return 0;
  return Math.round(numericAmount * 100);
}

/**
 * Verteilt den Gesamtbetrag centgenau auf aktive Mitglieder und führt dann die
 * offenen Soll- und Habenbeträge mit möglichst wenigen Zahlungen zusammen.
 * Verbleibende einzelne Cent werden nachvollziehbar nach Mitglieds-ID verteilt.
 */
export function calculateBalanceSettlementSuggestions(
  entries: BalanceSettlementEntry[],
  members: BalanceSettlementMember[],
  settlements: BalanceSettlementTransfer[] = [],
): BalanceSettlementResult {
  const participants = members
    .filter((member) => member.isActive !== false)
    .sort((left, right) => left.id - right.id);

  const paymentsByMember = participants.map((member) => ({
    member,
    paymentCents: entries.reduce((sum, entry) => {
      if (entry.memberId !== member.id || entry.entryType !== "payment") return sum;
      return sum + toPositiveCents(entry.amount);
    }, 0),
  }));
  const totalPaymentCents = paymentsByMember.reduce((sum, item) => sum + item.paymentCents, 0);

  if (participants.length < 2) {
    return { totalPaymentCents, participantCount: participants.length, suggestions: [] };
  }

  const baseShareCents = Math.floor(totalPaymentCents / participants.length);
  const remainingCents = totalPaymentCents % participants.length;
  const balances = paymentsByMember.map((item, index) => ({
    ...item,
    // Die ersten Mitglieder nach ID tragen bei nicht exakt teilbaren Centbeträgen
    // jeweils einen Cent mehr. So stimmt die Summe immer genau.
    netCents: item.paymentCents - baseShareCents - (index < remainingCents ? 1 : 0),
  }));
  const balanceByMember = new Map(balances.map(item => [item.member.id, item]));
  for (const settlement of settlements) {
    if (settlement.deletedAt != null || settlement.payerMemberId === settlement.recipientMemberId) continue;
    const payer = balanceByMember.get(settlement.payerMemberId);
    const recipient = balanceByMember.get(settlement.recipientMemberId);
    // Wie bei Bestandsausgaben zählen nur aktive Mitglieder. Bei inaktiven/entfernten
    // Beteiligten ignorieren wir BEIDE Seiten, nie nur eine (Netto-Summe bleibt null).
    if (!payer || !recipient) continue;
    const amount = Number(settlement.amount);
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 9999999
      || !/^\d+(?:\.\d{1,2})?$/.test(String(amount))) continue;
    const amountCents = toPositiveCents(settlement.amount);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) continue;
    payer.netCents += amountCents;
    recipient.netCents -= amountCents;
  }
  const creditors = balances.filter((item) => item.netCents > 0).map((item) => ({ ...item }));
  const debtors = balances.filter((item) => item.netCents < 0).map((item) => ({ ...item, debtCents: -item.netCents }));
  const suggestions: BalanceSettlementSuggestion[] = [];

  let creditorIndex = 0;
  let debtorIndex = 0;
  while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
    const creditor = creditors[creditorIndex];
    const debtor = debtors[debtorIndex];
    const amountCents = Math.min(creditor.netCents, debtor.debtCents);
    if (amountCents > 0) {
      suggestions.push({
        payerMemberId: debtor.member.id,
        payerMemberName: debtor.member.memberName,
        recipientMemberId: creditor.member.id,
        recipientMemberName: creditor.member.memberName,
        amountCents,
      });
      creditor.netCents -= amountCents;
      debtor.debtCents -= amountCents;
    }
    if (creditor.netCents === 0) creditorIndex += 1;
    if (debtor.debtCents === 0) debtorIndex += 1;
  }

  return { totalPaymentCents, participantCount: participants.length, suggestions };
}
