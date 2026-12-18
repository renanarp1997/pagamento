"use client";

import { STATUS_LABELS } from "@/lib/constants";
import { formatLongDate, getWeekdayIndex, isToday, WEEKDAY_ABBR } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import type { DayConfiguration, DayStatus } from "@/types/payment";

type Props = {
  value: number;
  closed: boolean;
  day: number;
  month: number;
  year: number;
  status: DayStatus;
  configuration?: DayConfiguration;
  holidayName?: string;
  onClick: () => void;
  onConfigure: (button: HTMLButtonElement) => void;
  selectionMode?: boolean;
  selected?: boolean;
  onSelect?: () => void;
};

const normalStyles: Record<DayStatus, string> = {
  P: "border-dashed border-slate-300 bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-300",
  O: "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
  V: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-100",
  M: "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100"
};

export function DayCard({ value, closed, day, month, year, status, configuration, holidayName, onClick, onConfigure, selectionMode = false, selected = false, onSelect }: Props) {
  const weekday = getWeekdayIndex(year, month, day);
  const isAbsence = !configuration?.holiday?.isHoliday && configuration?.workStatus === "absence";
  const isHoliday = Boolean(holidayName || configuration?.holiday?.isHoliday);
  const pendingHoliday = isHoliday && status === "P";
  const label = pendingHoliday ? "Feriado" : isAbsence ? "Falta" : configuration?.holiday?.workedStatus === "not_worked" ? "Não trabalhou" : STATUS_LABELS[status];
  const style = pendingHoliday
    ? "border-violet-200 bg-violet-50 text-violet-950 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-100"
    : isAbsence
      ? "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-100"
      : normalStyles[status];
  const modified = configuration?.valueOverride && configuration.valueOverride.type !== "default";
  const statusIcon = pendingHoliday ? "★" : isAbsence ? "!" : status === "V" ? "✓" : status === "M" ? "½" : status === "P" ? "?" : "—";

  return (
    <article className={`day-card-pop group relative min-h-[124px] min-w-0 rounded-2xl border shadow-md transition hover:z-10 hover:-translate-y-1 hover:shadow-xl sm:min-h-[134px] ${style} ${selected ? "ring-4 ring-cyan-400 ring-offset-2 dark:ring-cyan-300" : isToday(year, month, day) ? "ring-2 ring-teal-300 ring-offset-2 ring-offset-white dark:ring-teal-400 dark:ring-offset-slate-950" : ""}`}>
      <button disabled={closed} type="button" onClick={selectionMode ? onSelect : onClick} aria-pressed={selectionMode ? selected : undefined} title={`${formatLongDate(year, month, day)}\n${label}\n${formatCurrency(value)}`} className="grid h-full w-full grid-rows-[auto_1fr_auto] overflow-hidden rounded-[inherit] px-1.5 py-1.5 text-center outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-teal-500/30 min-[380px]:px-2 sm:px-1 sm:py-2">
        <span className="sr-only">{selectionMode ? selected ? "Remover da seleção" : "Adicionar à seleção" : ""} {holidayName} {closed ? "Fechado" : ""}</span>
        <span className="pr-5 text-[11px] font-black uppercase leading-none tracking-[0.08em] opacity-75">{WEEKDAY_ABBR[weekday]}</span>
        <span className="self-center text-[32px] font-black leading-none">{day}</span>
        <span className="min-w-0">
          <span className="block break-words text-[9px] font-black uppercase leading-tight"><span aria-hidden="true">{statusIcon} </span>{label}</span>
          <span className="mt-0.5 block break-words text-[11px] font-black leading-none">{formatCurrency(value)}</span>
          <span className="mt-0.5 flex min-h-2 items-center justify-center gap-1 text-[8px] font-black leading-none">
            {modified ? <span aria-label="Valor alterado" title="Valor alterado">✎</span> : null}
            {configuration?.absence?.reason ? <span aria-label="Motivo registrado" title="Motivo registrado">●</span> : null}
            {configuration?.observation ? <span aria-label="Observação registrada" title={configuration.observation}>◆</span> : null}
          </span>
        </span>
      </button>
      {closed ? <span className="absolute right-1 top-1 text-xs" aria-label="Fechado">🔒</span> : selectionMode ? <span aria-hidden="true" className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-lg bg-cyan-500 text-xs font-black text-white">{selected ? "✓" : "+"}</span> : <button type="button" aria-label={`Configurar dia ${day}`} title="Configurar dia" onClick={(event) => { event.stopPropagation(); onConfigure(event.currentTarget); }} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-lg bg-white/85 text-xs font-black shadow-sm outline-none hover:bg-white focus-visible:ring-4 focus-visible:ring-teal-500/30 dark:bg-slate-950/80 sm:h-7 sm:w-7 sm:text-sm">⋮</button>}
    </article>
  );
}
