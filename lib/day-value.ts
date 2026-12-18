import type { DayConfiguration, DayStatus, PaymentRates } from "../types/payment.ts";

export function cents(amount = 0) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const result = Math.round((amount + Number.EPSILON * amount) * 100);
  return Number.isSafeInteger(result) ? result : 0;
}

export function parseMoney(text: string) {
  const raw = text.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$|^\d+\.\d{1,2}$/.test(raw)) return NaN;
  const value = Number(raw.includes(",") || /\.\d{3}$/.test(raw) ? raw.replaceAll(".", "").replace(",", ".") : raw);
  return value <= 9999999999.99 ? value : NaN;
}

export function getNextQuickStatus(status: DayStatus): DayStatus {
  return status === "V" ? "M" : status === "M" ? "O" : "V";
}

export function nextHolidayStatus(status: DayStatus): DayStatus {
  return status === "O" ? "P" : getNextQuickStatus(status);
}

export function calculateDayValue(status: DayStatus, configuration: DayConfiguration | undefined, rates: PaymentRates) {
  const full = cents(rates.fullDay);
  const half = cents(rates.halfDay);
  let value = status === "V" ? full : status === "M" ? half : 0;
  const holiday = configuration?.holiday;
  if (holiday?.isHoliday && holiday.workedStatus === "off") return 0;
  if (holiday?.isHoliday) {
    const normal = holiday.workedStatus === "half" ? half : holiday.workedStatus === "pending" ? 0 : full;
    value = holiday.workedStatus === "pending" ? 0 : holiday.paymentType === "custom" ? cents(holiday.customValue)
      : holiday.paymentType === "double" ? normal * 2
      : holiday.paymentType === "normal" ? normal : 0;
  } else if (configuration?.workStatus === "absence") {
    const absence = configuration.absence;
    if (absence?.paymentType === "paid") value = full;
    else if (absence?.paymentType === "custom_discount") value = Math.max(0, full - cents(absence.customDiscount));
    else if (absence?.paymentType !== "no_change") value = 0;
  }
  const override = configuration?.valueOverride;
  if (override?.type === "final_value") value = cents(override.value);
  if (override?.type === "addition") value += cents(override.value);
  if (override?.type === "discount") value -= cents(override.value);
  return Math.max(0, value) / 100;
}
