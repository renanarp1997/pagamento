"use client";

import { useMemo, useState } from "react";
import { PaymentPeriodSelector } from "@/components/PaymentPeriodSelector";
import { DEFAULT_PAYMENT_SETTINGS } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { cents, parseMoney } from "@/lib/day-value";
import { WEEKDAY_ABBR } from "@/lib/date";
import { getEffectiveRates, periodLimit, sharedDailySettings, estimateSchedule, plannedStatus, cycleWeekday } from "@/lib/payments";
import type { PaymentPeriod, PaymentSettings } from "@/types/payment";

type Props = {
  initialValues: PaymentSettings;
  onSave: (settings: PaymentSettings) => void;
  onCancel?: () => void;
  onboarding?: boolean;
};

export function PaymentSettingsForm({ initialValues, onSave, onCancel, onboarding = false }: Props) {
  const [draft, setDraft] = useState<PaymentSettings>(() => sharedDailySettings(initialValues));
  const [halfDayText, setHalfDayText] = useState(initialValues.halfDayValue === null ? "" : formatInputValue(initialValues.halfDayValue));
  const [mainValueText, setMainValueText] = useState(() => formatInputValue(draft.dailyValue));
  const [reference, setReference] = useState(() => {
    const now = new Date();
    const saved = typeof window !== "undefined" ? sessionStorage.getItem("one-period") : null;
    return saved ?? [now.getFullYear(), String(now.getMonth()+1).padStart(2,"0"), now.getDate() <= 15 ? "first" : "second"].join("-");
  });
  const [year, month, half] = reference.split("-");
  const limit = periodLimit(draft.period, Number(year), Number(month), half === "first" ? "first" : "second");
  const errors = validate(draft);
  const now = new Date();
  const currentWeek = Math.floor((now.getDate() + new Date(now.getFullYear(), now.getMonth(), 1).getDay() - 1) / 7);
  const week = typeof window === "undefined" ? currentWeek : Number(sessionStorage.getItem("one-week") ?? currentWeek);
  const estimate = estimateSchedule(draft, Number(year), Number(month), half === "first" ? "first" : "second", week);
  const rates = useMemo(() => getEffectiveRates(draft), [draft]);
  const valid = Object.keys(errors).length === 0;

  function changePeriod(period: PaymentPeriod) {
    setDraft(current => ({ ...current, period }));
  }

  function changeMain(text: string) {
    const value = parseMoney(text);
    setMainValueText(text);
    setDraft(current => ({ ...current, dailyValue: value, periodValue: value }));
  }

  function changeHalf(raw: string) {
    const text = raw;
    setHalfDayText(text);
    setDraft((current) => ({ ...current, halfDayValue: text === "" ? null : parseMoney(text) }));
  }

  function restoreDefaults() {
    if (!window.confirm("Restaurar a modalidade Por diária e os valores padrão?")) return;
    const restored = { ...DEFAULT_PAYMENT_SETTINGS };
    setDraft(sharedDailySettings(restored));
    setMainValueText(formatInputValue(restored.dailyValue));
    setHalfDayText(formatInputValue(restored.halfDayValue));

  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          sessionStorage.setItem("one-period", reference);
          onSave(draft);
        }
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_310px]"
    >
      <div className="min-w-0 space-y-5">
        <div>
          <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">Como você recebe?</p>
          <PaymentPeriodSelector value={draft.period} onChange={changePeriod} />
        </div>

        <fieldset>
          <legend className="mb-2 font-bold">Dias de trabalho previstos</legend>
          <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">Toque para alternar entre folga, dia inteiro e meio período. Ao salvar, a escala será aplicada ao período selecionado, preservando feriados, faltas, valores especiais e dias fechados.</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {WEEKDAY_ABBR.map((name, i) => {
              const status = plannedStatus(draft, i);
              const tone = status === "V" ? "border-teal-700 bg-teal-700 text-white"
                : status === "M" ? "border-amber-400 bg-amber-200 text-amber-950"
                : "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200";
              return (
                <button key={name} type="button"
                  className={"min-h-16 touch-manipulation rounded-xl border py-2 text-xs font-black focus-visible:ring-4 focus-visible:ring-teal-500/50 " + tone}
                  onClick={() => setDraft(current => cycleWeekday(current, i))}>
                  {name}
                  <span className="mt-1 block text-[11px]">{status === "V" ? "Inteiro" : status === "M" ? "½ Meio" : "Folga"}</span>
                </button>
              );
            })}
          </div>
          {errors.schedule && <p role="alert" className="text-rose-600">{errors.schedule}</p>}
        </fieldset>
        {(draft.period === "monthly" || draft.period === "fortnightly") && <div className="flex flex-wrap gap-3">
          <label className="min-w-0 max-w-full">Mês de referência <input type="month" className="max-w-full rounded-lg bg-transparent p-2" value={year + "-" + month}
            onChange={e => { if (e.target.value) setReference(e.target.value + "-" + half); }} /></label>
          {draft.period === "fortnightly" && <select className="min-h-11 rounded-lg bg-white p-2 dark:bg-slate-900" aria-label="Quinzena de referência" value={half}
            onChange={e => setReference([year,month,e.target.value].join("-"))}><option value="first">1ª quinzena</option><option value="second">2ª quinzena</option></select>}
        </div>}
        <CurrencyField
          label="Valor final da diária"
          value={mainValueText}
          onChange={changeMain}
          onBlur={() => !errors.main && setMainValueText(formatInputValue(draft.dailyValue))}
          error={errors.main}
          autoFocus={onboarding}
        />

        <p className="text-sm font-semibold text-teal-800 dark:text-teal-300">A diária e o meio período valem para todas as modalidades.</p>

        <CurrencyField
          label="Valor do meio período (opcional)"
          value={halfDayText}
          onChange={changeHalf}
          onBlur={() => !errors.half && halfDayText && setHalfDayText(formatInputValue(draft.halfDayValue ?? 0))}
          error={errors.half}
        />
        {draft.period !== "daily" && <RateConverter key={draft.period} limit={limit} onApply={changeMain} />}
        {draft.halfDayValue === null ? (
          <p className="-mt-3 text-xs font-semibold text-slate-500">Sem valor personalizado, será usada metade da diária calculada.</p>
        ) : null}

        <div className="grid gap-3 pt-2 min-[460px]:flex min-[460px]:flex-wrap">
          <button disabled={!valid} type="submit" className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-slate-950 px-6 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-slate-950 min-[460px]:w-auto">
            {onboarding ? "Continuar →" : "Salvar alterações"}
          </button>
          {onCancel ? <button type="button" onClick={onCancel} className="h-12 w-full rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 min-[460px]:w-auto">Cancelar</button> : null}
          {!onboarding ? <button type="button" onClick={restoreDefaults} className="h-12 w-full rounded-xl px-4 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-[460px]:w-auto">Restaurar padrão</button> : null}
        </div>
      </div>

      <aside className="rounded-3xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/70">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300">Resumo</p>
        <Preview label="Diária" value={rates.fullDay} tone="emerald" />
        <Preview label="Meio período" value={rates.halfDay} tone="amber" />
        {draft.period !== "daily" && <>
          <Preview label={summaryLabel(draft.period)} value={estimate.total} tone="emerald" />
          <p className="mt-3 text-sm">{estimate.full} {estimate.full === 1 ? "dia inteiro" : "dias inteiros"} · {estimate.partial} {estimate.partial === 1 ? "meio período" : "meios períodos"}</p>
          <p className="mt-1 text-xs">Estimativa pela escala, sem feriados nem ajustes individuais.</p>
        </>}
        <p className="mt-5 text-sm font-medium leading-6 text-slate-500 dark:text-slate-400">As alterações valem para períodos abertos. Feche o período na calculadora para preservar os valores.</p>
      </aside>
    </form>
  );
}

function CurrencyField({ label, value, onChange, onBlur, error, autoFocus = false }: { label: string; value: string; onChange: (value: string) => void; onBlur: () => void; error?: string; autoFocus?: boolean }) {
  const id = label.toLowerCase().replace(/\W+/g, "-");
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold text-slate-700 dark:text-slate-200">{label}</label>
      <span className={`mt-2 flex h-16 items-center rounded-2xl border bg-white px-5 shadow-sm focus-within:ring-4 dark:bg-slate-950 ${error ? "border-rose-400 focus-within:ring-rose-400/10" : "border-slate-200 focus-within:border-teal-500 focus-within:ring-teal-500/10 dark:border-slate-700"}`}>
        <span className="mr-3 text-lg font-black text-slate-600 dark:text-slate-300">R$</span>
        <input id={id} autoFocus={autoFocus} inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} className="min-w-0 flex-1 bg-transparent text-2xl font-black outline-none" placeholder="0,00" aria-invalid={Boolean(error)} />
      </span>
      {error ? <p className="mt-2 text-sm font-semibold text-rose-600">{error}</p> : null}
    </div>
  );
}

function RateConverter({ limit, onApply }: { limit: number; onApply: (text: string) => void }) {
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState("");
  const count = Number(days);
  const validDays = Number.isInteger(count) && count > 0 && count <= limit;
  const value = parseMoney(amount);
  const daily = validDays ? Math.round(cents(value) / count) / 100 : 0;
  return (
    <details className="space-y-3 rounded-xl border p-3 dark:border-slate-700">
      <summary className="cursor-pointer text-sm font-bold">Calcular a diária pelo valor do período</summary>
      <CurrencyField label="Valor do período" value={amount} onChange={setAmount}
        onBlur={() => { if (value > 0) setAmount(formatInputValue(value)); }}
        error={amount && !(value > 0) ? "Informe um valor positivo." : undefined} />
      <NumberField label="Dias considerados" value={days} onChange={setDays}
        error={days && !validDays ? "Informe de 1 a " + limit + " dias inteiros." : undefined} />
      <button type="button" disabled={!daily} className="rounded-lg bg-teal-700 p-3 text-white disabled:opacity-50"
        onClick={() => onApply(formatInputValue(daily))}>Usar diária de {formatCurrency(daily)}</button>
    </details>
  );
}

function NumberField({ label, value, onChange, error }: { label: string; value: string; onChange: (value: string) => void; error?: string }) {
  return (
    <div>
      <label htmlFor="work-days" className="text-sm font-bold text-slate-700 dark:text-slate-200">{label}</label>
      <input id="work-days" type="number" min="1" step="1" inputMode="numeric" value={value} onChange={(event) => onChange(event.target.value)} className={`mt-2 h-14 w-full rounded-2xl border bg-white px-5 text-lg font-black outline-none focus:ring-4 dark:bg-slate-950 ${error ? "border-rose-400" : "border-slate-200 focus:border-teal-500 focus:ring-teal-500/10 dark:border-slate-700"}`} aria-invalid={Boolean(error)} />
      {error ? <p className="mt-2 text-sm font-semibold text-rose-600">{error}</p> : null}
    </div>
  );
}

function Preview({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" }) {
  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900"><span className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300"><span className={`h-2.5 w-2.5 rounded-full ${tone === "emerald" ? "bg-emerald-500" : "bg-amber-400"}`} />{label}</span><span className="font-black">{formatCurrency(Number.isFinite(value) ? Math.max(0, value) : 0)}</span></div>;
}

function validate(settings: PaymentSettings) {
  const errors: { schedule?: string; main?: string; half?: string } = {};
  if (!Number.isFinite(settings.dailyValue) || settings.dailyValue <= 0) errors.main = "Informe um valor maior que zero.";
  if (settings.halfDayValue !== null && (!Number.isFinite(settings.halfDayValue) || settings.halfDayValue < 0)) errors.half = "Informe um valor não negativo com até duas casas decimais.";
  if (settings.weekdays?.length === 0) errors.schedule = "Selecione ao menos um dia da semana.";
  return errors;
}

function summaryLabel(period: PaymentPeriod) {
  return { daily: "Dia inteiro", weekly: "Previsão semanal", fortnightly: "Previsão quinzenal", monthly: "Previsão mensal" }[period];
}

function formatInputValue(value: number) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? Math.max(0, value) : 0);
}
