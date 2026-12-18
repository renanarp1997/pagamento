import { getPeriodDays, getDaysInMonth, calendarDate, getVisibleDays } from "./date.ts";
import { calculateDayValue, cents } from "./day-value.ts";
import { getBrazilianHoliday, toIsoDate } from "./holidays.ts";
import type { DayConfiguration, DayStatus, MonthData, PaymentRates, PaymentSettings, Period, PeriodData, PeriodSummary } from "../types/payment.ts";

export { calculateDayValue };
export const weekdays = [1, 2, 3, 4, 5];

type Schedule = Pick<PaymentSettings, "weekdays" | "halfWeekdays">;

export function plannedStatus(schedule: Schedule, day: number): DayStatus {
  if (!(schedule.weekdays ?? weekdays).includes(day)) return "O";
  return schedule.halfWeekdays?.includes(day) ? "M" : "V";
}

export function cycleWeekday(settings: PaymentSettings, day: number): PaymentSettings {
  const current = plannedStatus(settings, day);
  const active = new Set(settings.weekdays ?? weekdays);
  const half = new Set(settings.halfWeekdays);
  if (current === "O") active.add(day);
  if (current === "V") half.add(day);
  if (current === "M") { active.delete(day); half.delete(day); }
  return { ...settings, weekdays: [...active], halfWeekdays: [...half] };
}

export function periodLimit(mode: PaymentSettings["period"], year: number, month: number, half: Period) {
  return mode === "weekly" ? 7 : mode === "fortnightly" ? getPeriodDays(year, month, half).length
    : mode === "monthly" ? getDaysInMonth(year, month) : 1;
}

export function getEffectiveRates(settings: PaymentSettings) {
  const byDay = settings.rateBasis === "daily" || settings.period === "daily";
  const divisor = byDay ? 1 : settings.workDaysPerPeriod;
  const amount = cents(byDay ? settings.dailyValue : settings.periodValue);
  const full = Number.isInteger(divisor) && divisor > 0 ? Math.round(amount / divisor) : 0;
  return {
    fullDay: full / 100,
    halfDay: (settings.halfDayValue == null ? Math.round(full / 2) : cents(settings.halfDayValue)) / 100,
    halfWeekdays: settings.halfWeekdays,
    weekdays: Array.isArray(settings.weekdays) && settings.weekdays.length ? settings.weekdays : weekdays
  };
}

export function normalizeMonthData(year: number, month: number, data?: Partial<MonthData> | null): MonthData {
  const fill = (period: Period): PeriodData => Object.fromEntries(getPeriodDays(year, month, period)
    .map(day => [day, data?.[period]?.[day] ?? "P"]));
  return { ...data, first: fill("first"), second: fill("second"), daySettings: data?.daySettings ?? {} };
}

export function resolveDay(year: number, month: number, day: number, data: MonthData, current: PaymentRates) {
  const iso = toIsoDate(year, month, day);
  const rates = data.closed?.[iso] ?? data.savedRates?.[iso] ?? current;
  const stored = data[day <= 15 ? "first" : "second"][day] ?? "P";
  const config = data.daySettings[iso];
  const automatic = getBrazilianHoliday(year, month, day);
  // Um feriado detectado pelo calendário não confirma presença nem dispensa.
  const work = config?.workStatus;
  const inferred: "pending" | "full" | "half" | "not_worked" = data.closed?.[iso] ? "not_worked" : work === "full" || work === "half" ? work : "pending";
  const holiday: DayConfiguration["holiday"] = config?.holiday?.isHoliday ? config.holiday : automatic
    ? { ...automatic, workedStatus: inferred, paymentType: inferred === "full" || inferred === "half" ? "normal" as const : "unpaid" as const } : undefined;
  const configuration = holiday ? { ...config, workStatus: config?.workStatus ?? "off", holiday } : config;
  const absence = !holiday && config?.workStatus === "absence";
  const status: DayStatus = holiday ? holiday.workedStatus === "pending" ? "P" : holiday.workedStatus === "full" ? "V" : holiday.workedStatus === "half" ? "M" : "O"
    : absence ? "O" : stored;
  const expected = (!holiday || status === "V" || status === "M" || status === "P") && plannedStatus(rates, new Date(year, month - 1, day).getDay()) !== "O";
  // Versões antigas pagavam zero por feriado não trabalhado no modo normal ou dobrado.
  const legacyZero = data.closed?.[iso] && holiday?.workedStatus === "not_worked"
    && !holiday.payWithoutWork && (holiday.paymentType === "normal" || holiday.paymentType === "double");
  const value = calculateDayValue(stored, legacyZero
    ? { ...configuration!, holiday: { ...holiday, paymentType: "unpaid" } }
    : configuration, rates);
  const dayOff = status === "O" && !absence && (!holiday || holiday.workedStatus === "off");
  return { iso, status, dayOff, stored, configuration, holiday, absence, expected, rates, value };
}

export function summarizeDays(entries: ReturnType<typeof resolveDay>[]): PeriodSummary {
  let fullDays = 0, halfDays = 0, full = 0, half = 0, total = 0;
  let daysOff = 0, absences = 0, holidays = 0, pending = 0, expected = 0, attended = 0;
  for (const entry of entries) {
    const amount = cents(entry.value);
    total += amount;
    if (entry.holiday) holidays++;
    if (entry.absence) absences++;
    if (entry.status === "P") pending++;
    if (entry.status === "V") { fullDays++; full += amount; }
    if (entry.status === "M") { halfDays++; half += amount; }
    if (entry.dayOff) daysOff++;
    if (entry.expected) {
      expected++;
      if (entry.status === "V" || entry.status === "M") attended++;
    }
  }
  const workedDays = fullDays + halfDays;
  const totalDays = entries.length;
  return {
    fullDays, halfDays, workedDays, totalDays, daysOff, absences, holidays, pending, expected, attended,
    otherTotal: (total - full - half) / 100,
    fullTotal: full / 100, halfTotal: half / 100, total: total / 100,
    workedPercentage: expected ? Math.round(100 * attended / expected) : 0,
    averagePerWorkedDay: workedDays ? Math.round((full + half) / workedDays) / 100 : 0,
    averagePerCalendarDay: totalDays ? Math.round(total / totalDays) / 100 : 0
  };
}

export function summarizeMonth(data: MonthData, rates: PaymentRates, year: number, month: number) {
  const entries = Array.from({ length: getDaysInMonth(year, month) }, (_, i) => resolveDay(year, month, i + 1, data, rates));
  const monthly = summarizeDays(entries);
  return { first: summarizeDays(entries.slice(0, 15)), second: summarizeDays(entries.slice(15)), monthly, monthlyTotal: monthly.total, entries };
}

export function toggleClosure(data: MonthData, dates: string[], rates: PaymentRates, reopen: boolean) {
  const closed = { ...data.closed };
  const savedRates = { ...data.savedRates };
  const daySettings = { ...data.daySettings };
  for (const date of dates) {
    if (reopen) { delete closed[date]; delete savedRates[date]; }
    else if (!closed[date]) {
      const [year, month, day] = date.split("-").map(Number);
      const entry = resolveDay(year, month, day, data, rates);
      if (entry.holiday && entry.configuration) {
        daySettings[date] = { ...entry.configuration, holiday: { ...entry.holiday, payWithoutWork: entry.holiday.workedStatus === "not_worked" } };
      }
      closed[date] = entry.rates;
    }
  }
  return { ...data, closed, savedRates, daySettings };
}

// Ao restaurar, preserve apenas as tarifas dos dias que já tinham registros.
export function preserveRates(data: MonthData, year: number, month: number, rates: PaymentRates) {
  const savedRates = { ...data.savedRates };
  for (const [raw, status] of Object.entries({ ...data.first, ...data.second })) {
    const date = toIsoDate(year, month, Number(raw));
    if (status === "V" || status === "M" || data.daySettings?.[date]) savedRates[date] ??= rates;
  }
  return { ...data, savedRates };
}

// Configurações antigas calculavam a diária dividindo o salário pelo número de dias.
export function sharedDailySettings(settings: PaymentSettings): PaymentSettings {
  const dailyValue = getEffectiveRates(settings).fullDay;
  return { ...settings, rateBasis: "daily", dailyValue, periodValue: dailyValue, workDaysPerPeriod: 1 };
}

export function estimateSchedule(settings: PaymentSettings, year: number, month: number, half: Period, week: number) {
  const rates = getEffectiveRates(settings);
  let full = 0, partial = 0;
  for (const offset of getVisibleDays(year, month, settings.period, half, week)) {
    const date = calendarDate(year, month, offset);
    if (getBrazilianHoliday(date.year, date.month, date.day)) continue;
    const status = plannedStatus(rates, new Date(year, month - 1, offset).getDay());
    if (status === "V") full++;
    if (status === "M") partial++;
  }
  return { full, partial, total: (full * cents(rates.fullDay) + partial * cents(rates.halfDay)) / 100 };
}
