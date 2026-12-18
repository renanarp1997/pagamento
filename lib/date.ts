import { MONTHS } from "./constants.ts";
import type { Period, PaymentPeriod } from "@/types/payment";

export const WEEKDAY_ABBR = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"] as const;

export const WEEKDAY_NAMES = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado"
] as const;

export function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

export function getPeriodDays(year: number, month: number, period: Period) {
  const lastDay = getDaysInMonth(year, month);
  const start = period === "first" ? 1 : 16;
  const end = period === "first" ? 15 : lastDay;

  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export function getStorageKey(year: number, month: number) {
  return `payments-${year}-${String(month).padStart(2, "0")}`;
}

export function parseStorageKey(key: string) {
  const match = /^payments-(\d{4})-(\d{2})$/.exec(key);

  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2])
  };
}

export function formatMonthYear(year: number, month: number) {
  return `${MONTHS[month - 1]} ${year}`;
}

export function getWeekdayIndex(year: number, month: number, day: number) {
  return new Date(year, month - 1, day).getDay();
}

export function getCalendarLeadingBlanks(year: number, month: number, firstVisibleDay: number) {
  return getWeekdayIndex(year, month, firstVisibleDay);
}

export function isToday(year: number, month: number, day: number) {
  const today = new Date();

  return today.getFullYear() === year && today.getMonth() + 1 === month && today.getDate() === day;
}

export function formatLongDate(year: number, month: number, day: number) {
  const weekday = WEEKDAY_NAMES[getWeekdayIndex(year, month, day)];
  const monthName = MONTHS[month - 1];

  return `${weekday}, ${day} de ${monthName} de ${year}`;
}

export function weekDays(year: number, month: number, index: number) {
  const start = 1 - getWeekdayIndex(year, month, 1) + index * 7;
  return Array.from({ length: 7 }, (_, i) => start + i);
}

export function calendarDate(year: number, month: number, offset: number) {
  const date = new Date(year, month - 1, offset);
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

export function getVisibleDays(year: number, month: number, mode: PaymentPeriod, period: Period, weekIndex: number) {
  if (mode === "fortnightly") return getPeriodDays(year, month, period);
  const all = Array.from({ length: getDaysInMonth(year, month) }, (_, index) => index + 1);
  if (mode !== "weekly") return all;
  return weekDays(year, month, Math.min(weekIndex, Math.floor((getWeekdayIndex(year, month, 1) + all.length - 1) / 7)));
}
