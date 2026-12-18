import { getEffectiveRates, preserveRates } from "./payments.ts";
import type { DayConfiguration, MonthData, PaymentSettings } from "../types/payment.ts";

export const BACKUP_VERSION = 1;
export const SETTINGS_KEY = "quinzena-payment-settings";
export const HISTORY_KEY = "quinzena-payment-history-v1";
export const THEME_KEY = "quinzena-theme";

export type BackupCalendarEntry = { key: string; year: number; month: number; data: MonthData };
export type OneBlondBackup = {
  application: "One Blond";
  backupVersion: number;
  exportedAt: string;
  settings: PaymentSettings | null;
  calendarEntries: BackupCalendarEntry[];
  history: unknown[];
  customHolidays: Array<{ date: string; configuration: DayConfiguration }>;
  preferences: Record<string, unknown>;
};
export type StorageLike = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

export function createBackup(storage: StorageLike, now = new Date()): OneBlondBackup {
  const calendarEntries: BackupCalendarEntry[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    const match = key?.match(/^payments-(\d{4})-(\d{2})$/);
    if (!key || !match) continue;
    const data = readJson(storage.getItem(key), null) as MonthData | null;
    const entry = { key, year: Number(match[1]), month: Number(match[2]), data };
    if (!isCalendarEntry(entry)) throw new Error("Calendário local inválido.");
    calendarEntries.push(entry);
  }
  calendarEntries.sort((a, b) => a.year - b.year || a.month - b.month);
  return {
    application: "One Blond",
    backupVersion: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings: readJson(storage.getItem(SETTINGS_KEY), null) as PaymentSettings | null,
    calendarEntries,
    history: readJson(storage.getItem(HISTORY_KEY), []) as unknown[],
    customHolidays: calendarEntries.flatMap((entry) => Object.entries(entry.data.daySettings ?? {})
      .filter(([, configuration]) => configuration.holiday?.isHoliday)
      .map(([date, configuration]) => ({ date, configuration }))),
    preferences: { theme: storage.getItem(THEME_KEY) }
  };
}

export function migrateBackup(input: unknown): OneBlondBackup {
  if (!input || typeof input !== "object") throw new Error("Arquivo de backup inválido.");
  const source = input as Partial<OneBlondBackup> & { months?: BackupCalendarEntry[] };
  if (source.application !== "One Blond") throw new Error("Este arquivo não pertence ao One Blond.");
  const version = source.backupVersion ?? 0;
  if (version === 0 && !Array.isArray(source.months)) throw new Error("Versão de backup ausente.");
  if (source.customHolidays !== undefined && !Array.isArray(source.customHolidays)) throw new Error("Feriados inválidos.");
  if (version === 1 && (!Array.isArray(source.calendarEntries) || !("settings" in source) ||
    !Array.isArray(source.history) || !Array.isArray(source.customHolidays) ||
    !source.preferences || Array.isArray(source.preferences) || typeof source.preferences !== "object" ||
    typeof source.exportedAt !== "string" || !Number.isFinite(Date.parse(source.exportedAt)))) {
    throw new Error("O arquivo de backup está incompleto.");
  }
  const theme = source.preferences?.theme;
  if (theme != null && theme !== "dark" && theme !== "light") throw new Error("Tema inválido.");

  if (!Number.isInteger(version) || version < 0) throw new Error("Versão de backup inválida.");
  if (version > BACKUP_VERSION) throw new Error("Este backup foi criado por uma versão mais recente.");
  const entries = Array.isArray(source.calendarEntries) ? source.calendarEntries : Array.isArray(source.months) ? source.months : null;
  if (!entries || !entries.every(isCalendarEntry) || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error("Calendário inválido. Nenhum dado foi importado.");
  const byMonth = new Map(entries.map(entry => [entry.key.slice(9), entry.data]));
  const holidays = new Set<string>();
  for (const item of source.customHolidays ?? []) {
    const date = item?.date;
    const stored = typeof date === "string" && byMonth.get(date.slice(0, 7))?.daySettings[date];
    if (!stored || !stored.holiday?.isHoliday || holidays.has(date) ||
      JSON.stringify(item.configuration) !== JSON.stringify(stored)) throw new Error("Feriados inconsistentes no backup.");
    holidays.add(date);
  }
  if (source.settings != null && typeof source.settings !== "object") throw new Error("Configurações inválidas.");
  if (source.settings && "fullDay" in source.settings) {
    const legacy = source.settings as unknown as { fullDay: number; halfDay: number };
    return migrateBackup({ ...source, settings: { period: "daily", dailyValue: legacy.fullDay, periodValue: legacy.fullDay, halfDayValue: legacy.halfDay, workDaysPerPeriod: 1 } });
  }
  const settings = source.settings;
  if (settings && (!["daily","weekly","fortnightly","monthly"].includes(settings.period)
    || (settings.rateBasis !== undefined && settings.rateBasis !== "daily")
    || (settings.rateBasis === "daily" && settings.dailyValue <= 0)
    || settings.workDaysPerPeriod > ({ daily: 1, weekly: 7, fortnightly: 16, monthly: 31 })[settings.period]
    || !money(settings.dailyValue) || !money(settings.periodValue)
    || (settings.halfDayValue !== null && !money(settings.halfDayValue))
    || !Number.isInteger(settings.workDaysPerPeriod) || settings.workDaysPerPeriod < 1
    || (settings.period === "daily" ? settings.dailyValue : settings.periodValue) <= 0
    || !validSchedule(settings.weekdays, settings.halfWeekdays))) throw new Error("Tarifas inválidas no backup.");
  if (source.history !== undefined && (!Array.isArray(source.history) || !source.history.every(item => {
    if (!item || typeof item !== "object") return false;
    const record = item as {id:string; year:number; month:number; before:MonthData; createdAt:string; beforeRates?:unknown};
    return "action" in record && typeof record.action === "string" && typeof record.id === "string" && record.id.trim().length > 0 && typeof record.createdAt === "string" && Number.isFinite(Date.parse(record.createdAt))
      && (record.beforeRates === undefined || validRates(record.beforeRates))
      && isCalendarEntry({ ...record, key:"payments-" + record.year + "-" + String(record.month).padStart(2,"0"), data:record.before });
  }))) throw new Error("Histórico inválido no backup.");
  return {
    application: "One Blond",
    backupVersion: BACKUP_VERSION,
    exportedAt: typeof source.exportedAt === "string" ? source.exportedAt : new Date().toISOString(),
    settings: source.settings && typeof source.settings === "object" ? source.settings as PaymentSettings : null,
    calendarEntries: entries,
    history: uniqueHistory(source.history ?? []),
    customHolidays: Array.isArray(source.customHolidays) ? source.customHolidays : [],
    preferences: source.preferences && typeof source.preferences === "object" ? source.preferences : {}
  };
}

function uniqueHistory(items: unknown[]) {
  const byId = new Map<string, unknown>();
  for (const item of items) {
    const { id } = item as { id: string };
    if (byId.has(id) && JSON.stringify(byId.get(id)) !== JSON.stringify(item)) {
      throw new Error("Há versões diferentes com o mesmo identificador. Os dados locais foram mantidos.");
    }
    byId.set(id, item);
  }
  return [...byId.values()];
}

export function parseBackupFile(text: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("O arquivo não contém JSON válido.");
  }
  return migrateBackup(parsed);
}

export function importBackup(storage: StorageLike, backup: OneBlondBackup, mode: "merge" | "replace") {
  backup = migrateBackup(backup);
  if (mode === "replace" && !backup.calendarEntries.length && !backup.settings && !backup.history.length) {
    throw new Error("Um backup vazio não pode substituir seus dados.");
  }
  const previous = new Map<string, string>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && isOwnedKey(key)) previous.set(key, storage.getItem(key)!);
  }
  try {
    return applyBackup(storage, backup, mode);
  } catch (error) {
    for (const key of [...backup.calendarEntries.map(e => e.key), HISTORY_KEY, THEME_KEY, SETTINGS_KEY]) {
      if (!previous.has(key)) storage.removeItem(key);
    }
    // Liberar primeiro o espaço ocupado pelas gravações parciais.
    previous.forEach((value, key) => {
      if (storage.getItem(key) !== value) storage.removeItem(key);
    });
    previous.forEach((value, key) => {
      if (storage.getItem(key) !== value) storage.setItem(key, value);
    });
    throw error;
  }
}

function applyBackup(storage: StorageLike, backup: OneBlondBackup, mode: "merge" | "replace") {
  if (mode === "replace") {
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && isOwnedKey(key)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  }
  const currentHistory = mode === "merge" ? readJson(storage.getItem(HISTORY_KEY), []) as unknown[] : [];
  const identical = new Set(currentHistory.map(item => JSON.stringify(item)));
  const history = backup.history.filter(item => !identical.has(JSON.stringify(item))).map(item => {
    if (!backup.settings || !item || typeof item !== "object" || "beforeRates" in item) return item;
    return { ...item, beforeRates: getEffectiveRates(backup.settings) };
  });
  const versions = uniqueHistory([...history, ...currentHistory]);
  let conflicts = 0;
  backup.calendarEntries.forEach((entry) => {
    const current = mode === "merge" ? readJson(storage.getItem(entry.key), null) as MonthData | null : null;
    const localSettings = storage.getItem(SETTINGS_KEY);
    const incoming = mode === "merge" && backup.settings && localSettings && JSON.stringify(backup.settings) !== localSettings
      ? preserveRates(entry.data, entry.year, entry.month, getEffectiveRates(backup.settings))
      : entry.data;
    if (current && !isCalendarEntry({ ...entry, data: current })) throw new Error("Calendário local inválido.");
    const merged = current ? mergeMonthData(current, incoming, entry.key.slice(9)) : { result: incoming, conflicts: 0 };
    if (merged.conflicts) {
      conflicts += merged.conflicts;
      const rates = backup.settings ? getEffectiveRates(backup.settings) : undefined;
      const exists = versions.some(value => {
        const version = value as {year:number; month:number; before:MonthData; beforeRates?:unknown};
        return version.year === entry.year && version.month === entry.month &&
          JSON.stringify(version.before) === JSON.stringify(entry.data) &&
          JSON.stringify(version.beforeRates) === JSON.stringify(rates);
      });
      if (!exists) versions.unshift({
        id: crypto.randomUUID(), year: entry.year, month: entry.month, createdAt: backup.exportedAt,
        action: "Versão importada com conflitos", before: entry.data, beforeRates: rates
      });
    }
    storage.setItem(entry.key, JSON.stringify(merged.result));
  });
  if (backup.settings && (mode === "replace" || !storage.getItem(SETTINGS_KEY))) storage.setItem(SETTINGS_KEY, JSON.stringify(backup.settings));
  storage.setItem(HISTORY_KEY, JSON.stringify(versions));
  const theme = backup.preferences.theme;
  if (typeof theme === "string" && (mode === "replace" || !storage.getItem(THEME_KEY))) storage.setItem(THEME_KEY, theme);
  return conflicts;
}

export function countBackupRecords(backup: OneBlondBackup) {
  return backup.calendarEntries.reduce((total, entry) => total + Object.keys(entry.data.first).length + Object.keys(entry.data.second).length, 0);
}

function mergeMonthData(current: MonthData, incoming: MonthData, month: string) {
  const result = structuredClone(current);
  let conflicts = 0;
  for (const period of ["first", "second"] as const) {
    for (const [raw, status] of Object.entries(incoming[period])) {
      const day = Number(raw);
      const iso = month + "-" + raw.padStart(2, "0");
      const existing = current[period][day];
      const local = current.daySettings[iso];
      const remote = incoming.daySettings[iso];
      const lock = incoming.closed?.[iso];
      if (status === "P" && !remote && !lock && !incoming.savedRates?.[iso]) continue;
      const protectedDay = current.closed?.[iso] || current.savedRates?.[iso] || existing === "V" || existing === "M"
        || (existing === "O" && (!local || status === "P")) || (local && (existing !== "O" || local.holiday || local.absence ||
          local.valueOverride || local.workStatus === "off" || local.observation !== remote?.observation));
      if (protectedDay) {
        const same = existing === status && JSON.stringify(local) === JSON.stringify(remote);
        if (same && lock && !current.closed?.[iso] && !current.savedRates?.[iso]) {
          (result.closed ??= {})[iso] = lock;
        } else if (!same || (lock && JSON.stringify(lock) !== JSON.stringify(current.closed?.[iso])) ||
          (!lock && incoming.savedRates?.[iso] && JSON.stringify(incoming.savedRates[iso]) !== JSON.stringify(current.savedRates?.[iso] ?? current.closed?.[iso]))) {
          conflicts++;
        }
        continue;
      }
      result[period][day] = status;
      if (incoming.daySettings[iso]) result.daySettings[iso] = incoming.daySettings[iso];
      if (incoming.savedRates?.[iso]) (result.savedRates ??= {})[iso] = incoming.savedRates[iso];
      if (incoming.closed?.[iso]) (result.closed ??= {})[iso] = incoming.closed[iso];
    }
  }
  return { result, conflicts };
}

function isCalendarEntry(value: unknown): value is BackupCalendarEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<BackupCalendarEntry>;
  return typeof entry.key === "string" && /^payments-\d{4}-\d{2}$/.test(entry.key) &&
    typeof entry.year === "number" && typeof entry.month === "number" && entry.month >= 1 && entry.month <= 12 &&
    entry.key === "payments-" + entry.year + "-" + String(entry.month).padStart(2, "0") &&
    validMonth(entry.data, entry.key.slice(9), new Date(entry.year, entry.month, 0).getDate());
}

function money(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100));
}

function validSchedule(days: unknown, half?: unknown) {
  if (Array.isArray(days) && new Set(days).size !== days.length) return false;
  if (Array.isArray(half) && new Set(half).size !== half.length) return false;
  if (half !== undefined && (!Array.isArray(half) || half.some(day => !Array.isArray(days) || !days.includes(day)))) return false;
  return days === undefined || (Array.isArray(days) && days.length > 0 && days.every(day => Number.isInteger(day) && day >= 0 && day <= 6));
}

function validRates(value: unknown) {
  return !!value && typeof value === "object" && "fullDay" in value && "halfDay" in value &&
    money(value.fullDay) && money(value.halfDay) && validSchedule("weekdays" in value ? value.weekdays : undefined, "halfWeekdays" in value ? value.halfWeekdays : undefined);
}

function validMonth(data: MonthData | undefined, month: string, last: number) {
  if (!data || !data.first || !data.second || !data.daySettings) return false;
  for (const map of [data.first, data.second, data.daySettings, data.closed, data.savedRates]) {
    if (map !== undefined && (!map || typeof map !== "object" || Array.isArray(map))) return false;
  }
  for (const period of ["first", "second"] as const) {
    for (const [key, status] of Object.entries(data[period])) {
      const d = Number(key);
      if (!Number.isInteger(d) || String(d) !== key || d < 1 || d > last || (d <= 15) !== (period === "first") || !["P","V","M","O"].includes(status)) return false;
    }
  }
  const validDate = (iso:string) => iso.startsWith(month + "-") && iso.length === 10 && /^\d{2}$/.test(iso.slice(-2)) && Number(iso.slice(-2)) >= 1 && Number(iso.slice(-2)) <= last;
  for (const map of [data.closed, data.savedRates]) {
    if (map && Object.entries(map).some(([iso, rates]) => !validDate(iso) || !validRates(rates))) return false;
  }
  const recorded = (iso: string) => validDate(iso) && Number(iso.slice(-2)) in data[Number(iso.slice(-2)) <= 15 ? "first" : "second"];
  if (![...Object.keys(data.closed ?? {}), ...Object.keys(data.savedRates ?? {})].every(recorded)) return false;
  return Object.entries(data.daySettings).every(([iso, config]) => {
    if (!recorded(iso) || !config || !["full","half","absence","off","pending"].includes(config.workStatus)) return false;
    const { holiday, absence, valueOverride } = config;
    if (holiday !== undefined && (!holiday || typeof holiday.isHoliday !== "boolean" ||
      (holiday.payWithoutWork !== undefined && typeof holiday.payWithoutWork !== "boolean") ||
      (holiday.paymentType === "custom" && !money(holiday.customValue)))) return false;
    if (config.workStatus === "absence" && !absence) return false;
    if (absence?.paymentType === "custom_discount" && !money(absence.customDiscount)) return false;
    if (valueOverride && valueOverride.type !== "default" && !money(valueOverride.value)) return false;
    if (holiday && (!["full","half","not_worked","pending","off"].includes(holiday.workedStatus) || !["normal","double","custom","unpaid"].includes(holiday.paymentType))) return false;
    if (absence && !["unpaid","paid","custom_discount","no_change"].includes(absence.paymentType)) return false;
    if (valueOverride && !["default","final_value","addition","discount"].includes(valueOverride.type)) return false;
    return [holiday?.customValue, absence?.customDiscount, valueOverride?.value].every(value => value === undefined || money(value))
      && [holiday?.name, absence?.reason, config.observation].every(text => text === undefined || typeof text === "string");
  });
}

function isOwnedKey(key: string) {
  return /^payments-\d{4}-\d{2}$/.test(key) || [SETTINGS_KEY, HISTORY_KEY, THEME_KEY].includes(key);
}

function readJson(raw: string | null, fallback: unknown) {
  return raw === null ? fallback : JSON.parse(raw);
}
