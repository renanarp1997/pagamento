import { getStorageKey } from "@/lib/date";
import type { MonthData, PaymentRates } from "@/types/payment";
import { DEFAULT_PAYMENT_SETTINGS } from "@/lib/constants";
import { getEffectiveRates, summarizeMonth, preserveRates } from "@/lib/payments";

export const PAYMENT_HISTORY_KEY = "quinzena-payment-history-v1";
export const PAYMENT_HISTORY_EVENT = "quinzena-payment-history-change";
const MAX_HISTORY_ENTRIES = 200;

export type PaymentHistoryEntry = {
  id: string;
  createdAt: string;
  year: number;
  month: number;
  action: string;
  before: MonthData;
  beforeRates?: PaymentRates;
  summary?: {
    total: number;
    workedDays: number;
    absences: number;
    holidays: number;
  };
};

export function readPaymentHistory(): PaymentHistoryEntry[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PAYMENT_HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMonthWithHistory(
  year: number,
  month: number,
  before: MonthData,
  after: MonthData,
  action: string,
  allowClosureChange = false,
  newRates?: PaymentRates
) {
  if (JSON.stringify(before) === JSON.stringify(after)) return false;

  if (!allowClosureChange && Object.keys(before.closed ?? {}).some(iso => {
    const day = Number(iso.slice(-2));
    const period = day <= 15 ? "first" : "second";
    return before[period][day] !== after[period][day] ||
      JSON.stringify(before.closed?.[iso]) !== JSON.stringify(after.closed?.[iso]) ||
      JSON.stringify(before.daySettings[iso]) !== JSON.stringify(after.daySettings[iso]);
  })) return false;
  const rates = readRates();
  const entry: PaymentHistoryEntry = {
    id: `${Date.now()}-${crypto.randomUUID()}`,
    createdAt: new Date().toISOString(),
    year,
    month,
    action,
    before,
    beforeRates: rates,
    summary: createHistoricalSummary(after, year, month, newRates ?? rates)
  };
  const history = [entry, ...readPaymentHistory()].slice(0, MAX_HISTORY_ENTRIES);

  const previous = window.localStorage.getItem(PAYMENT_HISTORY_KEY);
  try {
    window.localStorage.setItem(PAYMENT_HISTORY_KEY, JSON.stringify(history));
    window.localStorage.setItem(getStorageKey(year, month), JSON.stringify(after));
  } catch {
    if (previous === null) window.localStorage.removeItem(PAYMENT_HISTORY_KEY);
    else window.localStorage.setItem(PAYMENT_HISTORY_KEY, previous);
    window.alert("Não foi possível salvar. Verifique o espaço disponível no navegador.");
    return false;
  }
  window.dispatchEvent(new Event(PAYMENT_HISTORY_EVENT));
  return true;
}

function readRates() {
  let settings = DEFAULT_PAYMENT_SETTINGS;
  try {
    const saved = JSON.parse(window.localStorage.getItem("quinzena-payment-settings") ?? "null");
    if (typeof saved?.fullDay === "number") return { fullDay: saved.fullDay, halfDay: saved.halfDay };
    if (saved && typeof saved === "object") settings = { ...DEFAULT_PAYMENT_SETTINGS, ...saved };
  } catch {}
  return getEffectiveRates(settings);
}

function createHistoricalSummary(data: MonthData, year: number, month: number, rates: PaymentRates) {
  const { total, workedDays, absences, holidays } = summarizeMonth(data, rates, year, month).monthly;
  return { total, workedDays, absences, holidays };
}

export function restoreHistoryEntry(entry: PaymentHistoryEntry, current: MonthData) {
  return saveMonthWithHistory(
    entry.year,
    entry.month,
    current,
    entry.beforeRates ? preserveRates(entry.before, entry.year, entry.month, entry.beforeRates) : entry.before,
    `Restauração: ${entry.action}`
  );
}
