"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { getStorageKey } from "@/lib/date";
import { normalizeMonthData, toggleClosure } from "@/lib/payments";
import { saveMonthWithHistory } from "@/lib/payment-history";
import { PAYMENT_HISTORY_EVENT } from "@/lib/payment-history";
import { applyBulkUpdate, clearCalendarDays, duplicateMonthData } from "@/lib/data-actions";
import type { BulkDayUpdate, DayConfiguration, DayStatus, MonthData, PaymentRates, UndoAction } from "@/types/payment";

export const PAYMENT_STORAGE_EVENT = "quinzena-payments-change";

function readMonthData(year: number, month: number, raw: string | null): MonthData {

  if (!raw) {
    return normalizeMonthData(year, month);
  }

  try {
    return normalizeMonthData(year, month, JSON.parse(raw) as Partial<MonthData>);
  } catch {
    return normalizeMonthData(year, month);
  }
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(PAYMENT_STORAGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(PAYMENT_STORAGE_EVENT, onStoreChange);
  };
}

export function useMonthPayment(year: number, month: number) {
  const storageKey = useMemo(() => getStorageKey(year, month), [year, month]);
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(storageKey),
    () => null
  );
  const data = useMemo(() => readMonthData(year, month, raw), [month, raw, year]);

  const closeDates = useCallback((dates: string[], rates: PaymentRates, reopen: boolean) => {
    const current = readMonthData(year, month, window.localStorage.getItem(storageKey));
    const updated = toggleClosure(current, dates, rates, reopen);
    if (saveMonthWithHistory(year, month, current, updated, reopen ? "Reabertura do período" : "Fechamento do período", true)) {
      window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
    }
  }, [month, storageKey, year]);

  const clearRange = useCallback((days: number[], action: string): UndoAction | null => {
    const current = readMonthData(year, month, window.localStorage.getItem(storageKey));
    const updated = clearCalendarDays(current, days, year, month);
    const undo: UndoAction = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      year,
      month,
      clearedState: JSON.stringify(updated),
      previousState: current
    };
    if (!saveMonthWithHistory(year, month, current, updated, action)) return null;
    window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
    return undo;
  }, [month, storageKey, year]);

  const undoClear = useCallback((undo: UndoAction) => {
    if (undo.year !== year || undo.month !== month || window.localStorage.getItem(storageKey) !== undo.clearedState) return false;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(undo.previousState));
    } catch {
      window.alert("Não foi possível desfazer a limpeza. A versão anterior está no histórico.");
      return false;
    }
    // A limpeza permanece no histórico para não descartar alterações posteriores.
    window.dispatchEvent(new Event(PAYMENT_HISTORY_EVENT));
    window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
    return true;
  }, [month, storageKey, year]);

  const saveDayConfiguration = useCallback((isoDate: string, status: DayStatus, configuration: DayConfiguration | null) => {
    const current = readMonthData(year, month, window.localStorage.getItem(storageKey));
    const daySettings = { ...current.daySettings };
    if (configuration) daySettings[isoDate] = configuration;
    else delete daySettings[isoDate];
    const day = Number(isoDate.slice(-2));
    const period = day <= 15 ? "first" : "second";
    const updated = { ...current, daySettings, [period]: { ...current[period], [day]: status } };
    if (current.closed?.[isoDate]) { window.alert("Esse período foi fechado."); return false; }
    if (JSON.stringify(current) === JSON.stringify(updated)) return true;
    if (!saveMonthWithHistory(year, month, current, updated, `Configuração do dia ${isoDate.slice(-2)}`)) return false;
    window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
    return true;
  }, [month, storageKey, year]);

  const updateManyDays = useCallback((days: number[], update: BulkDayUpdate) => {
    const current = readMonthData(year, month, window.localStorage.getItem(storageKey));
    const updated = applyBulkUpdate(current, days, year, month, update);
    if (saveMonthWithHistory(year, month, current, updated, `Edição em lote de ${days.length} dia(s)`)) window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
  }, [month, storageKey, year]);

  const duplicatePreviousMonth = useCallback(() => {
    const previousDate = new Date(year, month - 2, 1);
    const previousYear = previousDate.getFullYear();
    const previousMonth = previousDate.getMonth() + 1;
    const previousKey = getStorageKey(previousYear, previousMonth);
    const rawPrevious = window.localStorage.getItem(previousKey);
    if (!rawPrevious) return false;
    const source = readMonthData(previousYear, previousMonth, rawPrevious);
    const current = readMonthData(year, month, window.localStorage.getItem(storageKey));
    if (Object.keys(current.closed ?? {}).length) { window.alert("Reabra os períodos fechados antes de copiar o mês."); return false; }
    const copied = duplicateMonthData(source, normalizeMonthData(year, month), year, month);
    if (saveMonthWithHistory(year, month, current, copied, `Cópia de ${String(previousMonth).padStart(2, "0")}/${previousYear}`)) {
      window.dispatchEvent(new Event(PAYMENT_STORAGE_EVENT));
      return true;
    }
    return false;
  }, [month, storageKey, year]);

  return {
    data,
    closeDates,
    clearRange,
    undoClear,
    saveDayConfiguration,
    updateManyDays,
    duplicatePreviousMonth
  };
}
