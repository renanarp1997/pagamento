import { plannedStatus, summarizeMonth } from "./payments.ts";
import { getBrazilianHoliday, toIsoDate as dateKey } from "./holidays.ts";
import type { BulkDayUpdate, MonthData } from "../types/payment.ts";

export function clearCalendarDays(data: MonthData, days: number[], year: number, month: number): MonthData {
  days = days.filter(day => !data.closed?.[dateKey(year, month, day)]);
  const selected = new Set(days);
  const updated: MonthData = { ...data, first: { ...data.first }, second: { ...data.second }, daySettings: { ...data.daySettings } };
  if (updated.savedRates) {
    updated.savedRates = { ...updated.savedRates };
    for (const day of days) delete updated.savedRates[dateKey(year, month, day)];
  }
  days.forEach((day) => { updated[day <= 15 ? "first" : "second"][day] = "P"; });
  Object.keys(updated.daySettings).forEach((isoDate) => {
    if (isoDate.startsWith(`${year}-${String(month).padStart(2, "0")}-`) && selected.has(Number(isoDate.slice(-2)))) delete updated.daySettings[isoDate];
  });
  return updated;
}

export function applyBulkUpdate(data: MonthData, days: number[], year: number, month: number, changes: BulkDayUpdate, timestamp = new Date().toISOString()): MonthData {
  const result: MonthData = { ...data, first: { ...data.first }, second: { ...data.second }, daySettings: { ...data.daySettings } };
  days.forEach((day) => {
    const period = day <= 15 ? "first" : "second";
    const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const previous = result.daySettings[isoDate];
    if (data.closed?.[isoDate]) return;
    const holiday = previous?.holiday?.isHoliday ? previous.holiday : getBrazilianHoliday(year, month, day);
    let update = changes;
    if (changes.schedule) {
      const status = plannedStatus(changes.schedule, new Date(year, month - 1, day).getDay());
      if (holiday || previous?.workStatus === "absence" || previous?.valueOverride || result[period][day] === status) return;
      update = { status };
    }
    if (holiday && update.status) {
      if (!update.includeHolidays || update.absence) return;
      const workedStatus = ({ V: "full", M: "half", O: "off", P: "pending" } as const)[update.status];
      const paymentType = workedStatus === "off" || workedStatus === "pending" ? "unpaid"
        : previous?.holiday?.workedStatus === "full" || previous?.holiday?.workedStatus === "half"
          ? previous.holiday.paymentType : "normal";
      result[period][day] = update.status;
      result.daySettings[isoDate] = {
        ...previous, workStatus: "off", absence: undefined,
        holiday: { ...holiday, workedStatus, paymentType, payWithoutWork: false },
        valueOverride: workedStatus === "off" || workedStatus === "pending" ? undefined : previous?.valueOverride,
        updatedAt: timestamp
      };
      return;
    }
    if (update.status) result[period][day] = update.status;
    result.daySettings[isoDate] = {
      ...previous,
      workStatus: update.absence ? "absence" : update.status === "V" ? "full" : update.status === "M" ? "half" : update.status === "O" ? "off" : previous?.workStatus ?? ({V:"full", M:"half", O:"off", P:"pending"} as const)[data[period][day] ?? "P"],
      absence: update.absence ? { paymentType: "unpaid" } : update.status ? undefined : previous?.absence,
      observation: update.observation !== undefined ? update.observation.trim() || undefined : previous?.observation,
      valueOverride: update.absence ? undefined : update.finalValue !== undefined ? { type: "final_value", value: update.finalValue } : previous?.valueOverride,
      updatedAt: timestamp
    };
  });
  return result;
}

export function matchesSavedMonth(data: MonthData, monthLabel: string, term: string, filters: string[], year?: number, month?: number) {
  const configurations = Object.values(data.daySettings);
  const days = year && month ? summarizeMonth(data, {fullDay:0, halfDay:0}, year, month).entries : [];
  const searchable = [monthLabel, ...days.map(day => day.holiday?.name ?? ""), ...configurations.flatMap((item) => [item.observation ?? "", item.absence?.reason ?? "", item.holiday?.name ?? ""])].join(" ").toLocaleLowerCase("pt-BR");
  if (term && !searchable.includes(term.toLocaleLowerCase("pt-BR"))) return false;
  if (!filters.length) return true;
  if (days.length) return days.some(day => filters.some(filter => filter === "absence" ? day.absence : filter === "holiday" ? Boolean(day.holiday) : filter === "O" ? day.dayOff : filter === day.status));
  const statuses = [...Object.values(data.first), ...Object.values(data.second)];
  return filters.some((filter) => filter === "absence" ? configurations.some((item) => item.workStatus === "absence") : filter === "holiday" ? configurations.some((item) => item.holiday?.isHoliday) : statuses.includes(filter as "V" | "M" | "O"));
}

export function duplicateMonthData(source: MonthData, target: MonthData, year: number, month: number): MonthData {
  const validDays = new Set([...Object.keys(target.first), ...Object.keys(target.second)].map(Number));
  const copied: MonthData = {
    first: Object.fromEntries(Object.keys(target.first).map((day) => [Number(day), source.first[Number(day)] ?? "P"])),
    second: Object.fromEntries(Object.keys(target.second).map((day) => [Number(day), source.second[Number(day)] ?? "P"])),
    daySettings: {}
  };
  Object.entries(source.daySettings).forEach(([isoDate, configuration]) => {
    const day = Number(isoDate.slice(-2));
    if (validDays.has(day)) copied.daySettings[`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`] = { ...configuration, updatedAt: new Date().toISOString() };
  });
  return copied;
}
