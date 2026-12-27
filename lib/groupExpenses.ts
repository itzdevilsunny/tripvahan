export interface GroupExpenseItem {
  id: string;
  booking_id: string;
  trip_id?: string | null;
  created_by: string;
  payer: string;
  description: string;
  amount_inr: number;
  participants: string[];
  created_at: string;
}

export interface ParticipantBalance {
  name: string;
  paidInr: number;
  owedInr: number;
  netInr: number; // positive => should receive, negative => should pay
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountInr: number;
}

export interface GroupSettlementResult {
  totalExpensesInr: number;
  balances: ParticipantBalance[];
  transfers: SettlementTransfer[];
}

function normalizeName(name: string): string {
  return name.trim();
}

/**
 * Computes each participant's net balance and the minimum set of
 * `From -> To: ₹Amount` transfers using greedy creditor-to-debtor matching.
 */
export function computeMinimumTransfers(
  expenses: Array<{
    payer: string;
    amount_inr: number;
    participants: string[];
  }>
): GroupSettlementResult {
  const paidMap = new Map<string, number>();
  const owedMap = new Map<string, number>();
  const displayMap = new Map<string, string>();
  let totalExpensesInr = 0;

  const ensurePerson = (raw: string): string => {
    const clean = normalizeName(raw);
    const key = clean.toLowerCase();
    if (!displayMap.has(key)) displayMap.set(key, clean);
    if (!paidMap.has(key)) paidMap.set(key, 0);
    if (!owedMap.has(key)) owedMap.set(key, 0);
    return key;
  };

  for (const exp of expenses) {
    const amt = Number(exp.amount_inr) || 0;
    if (amt <= 0) continue;
    const payerName = normalizeName(exp.payer || "");
    if (!payerName) continue;

    const cleanParticipants = Array.from(
      new Set(
        (exp.participants || [])
          .map((p) => normalizeName(p))
          .filter(Boolean)
          .map((p) => p.toLowerCase())
      )
    );

    const participantNames =
      cleanParticipants.length > 0
        ? cleanParticipants.map((k) => {
            const orig = (exp.participants || []).find(
              (p) => normalizeName(p).toLowerCase() === k
            );
            return orig || k;
          })
        : [payerName];

    totalExpensesInr += amt;
    const payerKey = ensurePerson(payerName);
    paidMap.set(payerKey, (paidMap.get(payerKey) || 0) + amt);

    const share = amt / participantNames.length;
    for (const p of participantNames) {
      const pKey = ensurePerson(p);
      owedMap.set(pKey, (owedMap.get(pKey) || 0) + share);
    }
  }

  const balances: ParticipantBalance[] = Array.from(displayMap.entries())
    .map(([key, name]) => {
      const paidInr = Math.round((paidMap.get(key) || 0) * 100) / 100;
      const owedInr = Math.round((owedMap.get(key) || 0) * 100) / 100;
      const netInr = Math.round((paidInr - owedInr) * 100) / 100;
      return { name, paidInr, owedInr, netInr };
    })
    .sort((a, b) => b.netInr - a.netInr);

  // Greedy creditor-to-debtor matching in integer paise/rupees
  const creditors = balances
    .filter((b) => b.netInr > 0.01)
    .map((b) => ({ name: b.name, amount: Math.round(b.netInr) }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const debtors = balances
    .filter((b) => b.netInr < -0.01)
    .map((b) => ({ name: b.name, amount: Math.round(Math.abs(b.netInr)) }))
    .filter((d) => d.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const settled = Math.min(creditor.amount, debtor.amount);

    if (settled > 0) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amountInr: settled,
      });
    }

    creditor.amount -= settled;
    debtor.amount -= settled;

    if (creditor.amount <= 0) ci += 1;
    if (debtor.amount <= 0) di += 1;
  }

  return {
    totalExpensesInr: Math.round(totalExpensesInr),
    balances,
    transfers,
  };
}

export function formatSettlementShareText(params: {
  bookingCode: string;
  title: string;
  settlement: GroupSettlementResult;
}): string {
  const { bookingCode, title, settlement } = params;
  const lines = [
    `*Tripvahan Group Expense Settlement*`,
    `Booking: #${bookingCode} · ${title}`,
    `Total Group Expenses: ₹${settlement.totalExpensesInr.toLocaleString("en-IN")}`,
    ``,
  ];

  if (settlement.transfers.length === 0) {
    lines.push("All settled up — no transfers needed.");
  } else {
    lines.push("Minimum Transfers to Settle:");
    settlement.transfers.forEach((t, idx) => {
      lines.push(
        `${idx + 1}. ${t.from} → ${t.to}: ₹${t.amountInr.toLocaleString("en-IN")}`
      );
    });
  }

  return lines.join("\n");
}
