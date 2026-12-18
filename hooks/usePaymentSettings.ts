"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_PAYMENT_SETTINGS } from "@/lib/constants";
import { getVisibleDays, calendarDate, getStorageKey } from "@/lib/date";
import { applyBulkUpdate } from "@/lib/data-actions";
import { saveMonthWithHistory } from "@/lib/payment-history";
import { PAYMENT_STORAGE_EVENT } from "@/hooks/useMonthPayment";
import { getEffectiveRates, normalizeMonthData, plannedStatus } from "@/lib/payments";
import type { PaymentSettings } from "@/types/payment";

const STORAGE_KEY = "quinzena-payment-settings";
const SETTINGS_EVENT = "quinzena-payment-settings-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SETTINGS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SETTINGS_EVENT, onChange);
  };
}

function subscribeToHydration() {
  return () => {};
}

function parseSettings(raw: string | null): PaymentSettings | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PaymentSettings> & { fullDay?: number; halfDay?: number };
    if (typeof value.fullDay === "number" && typeof value.halfDay === "number") {
      return {
        period: "daily",
        dailyValue: value.fullDay,
        halfDayValue: value.halfDay,
        periodValue: value.fullDay,
        workDaysPerPeriod: 1
      };
    }
    if (
      !["daily", "weekly", "fortnightly", "monthly"].includes(value.period ?? "") ||
      typeof value.dailyValue !== "number" ||
      typeof value.periodValue !== "number" ||
      typeof value.workDaysPerPeriod !== "number" ||
      value.dailyValue < 0 ||
      value.periodValue < 0 ||
      value.workDaysPerPeriod <= 0 || !Number.isInteger(value.workDaysPerPeriod) ||
      (value.halfWeekdays !== undefined && (!Array.isArray(value.halfWeekdays) || value.halfWeekdays.some(day => !Array.isArray(value.weekdays) || !value.weekdays.includes(day)))) ||
      (value.weekdays !== undefined && (!Array.isArray(value.weekdays) || !value.weekdays.length || value.weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6))) ||
      (value.halfDayValue !== null && (typeof value.halfDayValue !== "number" || value.halfDayValue < 0))
    ) return null;
    if ((value.period === "daily" ? value.dailyValue : value.periodValue) <= 0) return null;
    return value as PaymentSettings;
  } catch {
    return null;
  }
}

function syncSchedule(settings: PaymentSettings) {
  const reference = sessionStorage.getItem("one-period");
  if (!reference) return;
  const [y, m, half] = reference.split("-");
  const year = Number(y), month = Number(m);
  const today = new Date();
  const currentWeek = Math.floor((today.getDate() + new Date(today.getFullYear(), today.getMonth(), 1).getDay() - 1) / 7);
  const week = Number(sessionStorage.getItem("one-week") ?? currentWeek);
  const offsets = getVisibleDays(year, month, settings.period, half === "first" ? "first" : "second", week);
  const groups = new Map<string, { year: number; month: number; days: number[] }>();
  for (const offset of offsets) {
    const date = calendarDate(year, month, offset);
    const key = getStorageKey(date.year, date.month);
    const group = groups.get(key) ?? { year: date.year, month: date.month, days: [] as number[] };
    group.days.push(date.day);
    groups.set(key, group);
  }
  const schedule = getEffectiveRates(settings);
  for (const [key, group] of groups) {
    const before = normalizeMonthData(group.year, group.month, JSON.parse(localStorage.getItem(key) ?? "null"));
    const after = applyBulkUpdate(before, group.days, group.year, group.month, { schedule });
    if (saveMonthWithHistory(group.year, group.month, before, after, "Aplicação da escala semanal", false, schedule)) {
      window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
    }
  }
}

export function usePaymentSettings() {
  const isReady = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false
  );
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(STORAGE_KEY),
    () => null
  );
  const saved = useMemo(() => parseSettings(raw), [raw]);
  const save = useCallback((settings: PaymentSettings) => {
    const validated = parseSettings(JSON.stringify(settings));
    if (!validated) {
      return;
    }
    const old = parseSettings(localStorage.getItem(STORAGE_KEY));
    const changed = !old || old.period !== validated.period ||
      Array.from({ length: 7 }, (_, day) => day).some(day => plannedStatus(old, day) !== plannedStatus(validated, day));
    const ratesOnly = old && !changed && (old.periodValue !== validated.periodValue || old.dailyValue !== validated.dailyValue ||
      old.halfDayValue !== validated.halfDayValue || old.workDaysPerPeriod !== validated.workDaysPerPeriod);
    if (!ratesOnly) syncSchedule(validated);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(validated));
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  }, []);

  return {
    settings: saved ?? { ...DEFAULT_PAYMENT_SETTINGS },
    rates: getEffectiveRates(saved ?? { ...DEFAULT_PAYMENT_SETTINGS }),
    isReady,
    isConfigured: saved !== null,
    save,
    restoreDefaults: () => save({ ...DEFAULT_PAYMENT_SETTINGS })
  };
}
