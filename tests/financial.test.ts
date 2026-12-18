import test from "node:test";
import assert from "node:assert/strict";
import { sharedDailySettings, estimateSchedule, cycleWeekday, plannedStatus, getEffectiveRates, normalizeMonthData, summarizeMonth, toggleClosure, periodLimit, resolveDay } from "../lib/payments.ts";
import { applyBulkUpdate, clearCalendarDays } from "../lib/data-actions.ts";
import { calendarDate, getPeriodDays, weekDays } from "../lib/date.ts";
import { nextHolidayStatus, cents, parseMoney, calculateDayValue } from "../lib/day-value.ts";
import { buildExportReport, buildCsvContent } from "../lib/export.ts";
import { buildAnnualSummary } from "../lib/annual-summary.ts";

const settings = { period: "fortnightly", dailyValue: 94, periodValue: 1034, workDaysPerPeriod: 11, halfDayValue: 45 } as const;
const rates = getEffectiveRates(settings);
const december = normalizeMonthData(2026, 12);
const days = getPeriodDays(2026, 12, "second").filter(d => rates.weekdays.includes(new Date(2026, 11, d).getDay()));

test("Natal não remunerado na marcação em massa e em dados antigos", () => {
  assert.equal(days.length, 12);
  const data = applyBulkUpdate(december, days, 2026, 12, {status:"V"});
  assert.equal(data.second[25], "P");
  data.second[25] = "V";
  data.daySettings["2026-12-25"] = { workStatus: "off", holiday: { isHoliday: true, name: "Natal", workedStatus: "not_worked", paymentType: "unpaid" } };
  const report = buildExportReport(2026, 12, data, rates);
  assert.equal(report.second.total, 1034);
  assert.equal(report.second.workedDays, 11);
  assert.equal(report.second.workedPercentage, 100);
  assert.equal(report.second.daysOff, 0);
  assert.equal(report.second.pending, 4);
  assert.equal(report.days[24].value, 0);
  assert.match(buildCsvContent(report), /Natal — Sem pagamento;0,00/);
  assert.equal(report.days.reduce((sum,d) => sum + cents(d.value),0), 103400);
});

test("feriados trabalham conforme configuração mesmo com status antigo conflitante", () => {
  const data = normalizeMonthData(2026,12);
  for (const [paymentType, workedStatus, value, count] of [
    ["normal","full",94,1], ["double","half",90,1], ["custom","not_worked",40,0], ["unpaid","not_worked",0,0]
  ] as const) {
    data.daySettings["2026-12-25"] = { workStatus:"off", holiday:{isHoliday:true, workedStatus, paymentType, customValue:40} };
    const report = buildExportReport(2026,12,data,rates);
    assert.equal(report.days[24].value,value);
    assert.equal(report.monthlyWorkedDays,count);
    assert.equal(report.monthlyTotal,value);
  }
});

test("fechamento protege contra limpeza e reajuste até reabertura", () => {
  const data = applyBulkUpdate(december,[16,17],2026,12,{status:"V"});
  const dates = ["2026-12-16"];
  const closed = toggleClosure(data, dates, rates, false);
  const raised = {fullDay:100,halfDay:50};
  assert.equal(summarizeMonth(closed,raised,2026,12).monthlyTotal,194);
  assert.equal(clearCalendarDays(closed,[16],2026,12).second[16],"V");
  assert.equal(buildExportReport(2026,12,toggleClosure(closed,dates,raised,true),raised).monthlyTotal,200);
});

test("faltas, folgas, meios e escala têm contagens independentes", () => {
  const data = normalizeMonthData(2026,12);
  data.second[16]="M";
  data.second[17]="O";
  data.daySettings["2026-12-18"]={workStatus:"absence",absence:{paymentType:"paid"}};
  const s = summarizeMonth(data,{...rates, weekdays:[3]},2026,12).second;
  assert.deepEqual([s.absences,s.daysOff,s.halfDays,s.workedDays,s.expected,s.workedPercentage],[1,1,1,1,3,33]);
  assert.equal(s.averagePerWorkedDay,45);
  assert.equal(s.total,139);
  assert.equal(resolveDay(2026,12,18,data,rates).status,"O");
});

test("validação monetária e arredondamento em centavos", () => {
  assert.equal(parseMoney("1.034,00"),1034);
  for (const raw of ["-1","", "0,001","NaN","1e9","3..2"]) assert.ok(Number.isNaN(parseMoney(raw)));
  assert.equal(cents(1.005),101);
  assert.equal(calculateDayValue("V",{workStatus:"full",valueOverride:{type:"addition",value:0.2}},{fullDay:0.1,halfDay:0}),0.3);
  assert.equal(getEffectiveRates({...settings,workDaysPerPeriod:0}).fullDay,0);
  assert.equal(getEffectiveRates({...settings,periodValue:100,workDaysPerPeriod:3}).fullDay,33.33);
  const summary = buildAnnualSummary([0.1,0.2].map((total,month)=>({month,total,workedDays:1,absences:0,holidays:0})));
  assert.equal(summary.total,0.3);
  assert.equal(summary.average,0.15);
});

test("limites por mês e semanas na virada do ano", () => {
  for (const [year,month,length] of [[2025,2,28],[2024,2,29],[2026,4,30],[2026,1,31]]) {
    assert.equal(periodLimit("weekly",year,month,"first"),7);
    assert.equal(periodLimit("monthly",year,month,"first"),length);
    assert.equal(periodLimit("fortnightly",year,month,"second"),length-15);
    assert.equal(periodLimit("fortnightly",year,month,"first"),15);
  }
  const dates = weekDays(2027,1,0).map(offset=>calendarDate(2027,1,offset));
  assert.deepEqual(dates[0],{year:2026,month:12,day:27});
  assert.deepEqual(dates[6],{year:2027,month:1,day:2});
});

const base = applyBulkUpdate(december, days, 2026, 12, {status:"V"});
const christmas = "2026-12-25";

for (const [work, payment, total, count] of [
  ["pending","unpaid",1034,11], ["full","normal",1128,12], ["full","double",1222,12],
  ["half","normal",1079,12], ["not_worked","unpaid",1034,11], ["half","double",1124,12],
  ["full","custom",1157.45,12], ["full","unpaid",1034,12], ["not_worked","normal",1128,11]
] as const) {
  test("Natal " + work + " / " + payment + " = " + total, () => {
    const data = structuredClone(base);
    if (work !== "pending") data.daySettings[christmas] = {workStatus:"off",holiday:{
      isHoliday:true, name:"Natal", workedStatus:work, paymentType:payment, customValue:123.45
    }};
    const report = buildExportReport(2026,12,data,rates);
    assert.equal(report.monthlyTotal,total);
    assert.equal(report.monthlyWorkedDays,count);
    assert.equal(report.second.daysOff,0);
    assert.equal(report.second.pending,work === "pending" ? 5 : 4);
    assert.equal(report.second.total,total);
    assert.equal(report.days.reduce((sum,entry)=>sum+cents(entry.value),0),cents(total));
    assert.ok(buildCsvContent(report).includes(total.toFixed(2).replace(".",",")));
    assert.equal(buildAnnualSummary([{month:12,...report.monthly}]).total,total);
    const frozen = toggleClosure(data,[christmas],rates,false);
    assert.equal(resolveDay(2026,12,25,frozen,{fullDay:200,halfDay:100}).value,report.days[24].value);
  });
}

for (const [period, workDaysPerPeriod] of [["daily",1],["weekly",5],["fortnightly",11],["monthly",22]] as const) {
  test("diária e meio independentes em " + period, () => {
    const mode = getEffectiveRates({...settings,period,workDaysPerPeriod,periodValue:94*workDaysPerPeriod});
    assert.equal(mode.fullDay,94);
    assert.equal(mode.halfDay,45);
    const updated = applyBulkUpdate(base,[25],2026,12,{status:"M",includeHolidays:true});
    assert.equal(summarizeMonth(updated,mode,2026,12).monthlyTotal,1079);
    assert.equal(resolveDay(2026,12,25,base,mode).status,"P");
  });
}

test("lote preserva feriado dobrado e não altera datas fechadas", () => {
  const data = structuredClone(base);
  data.daySettings[christmas] = {workStatus:"off",holiday:{isHoliday:true,workedStatus:"full",paymentType:"double"}};
  const updated = applyBulkUpdate(data,[25],2026,12,{status:"M",includeHolidays:true});
  assert.equal(resolveDay(2026,12,25,updated,rates).value,90);
  const closed = toggleClosure(updated,[christmas],rates,false);
  assert.deepEqual(applyBulkUpdate(closed,[25],2026,12,{status:"V",includeHolidays:true}),closed);
});

test("fechamento antigo não passa a pagar feriado não trabalhado após atualização", () => {
  const data = structuredClone(base);
  data.closed = { [christmas]: rates };
  data.daySettings[christmas] = {workStatus:"off", holiday:{isHoliday:true,workedStatus:"not_worked",paymentType:"normal"}};
  assert.equal(resolveDay(2026,12,25,data,rates).value,0);
});

test("sábado alterna entre folga, inteiro, meio e folga", () => {
  const full = cycleWeekday(settings, 6);
  const half = cycleWeekday(full, 6);
  assert.equal(plannedStatus(rates, 6), "O");
  assert.equal(plannedStatus(full, 6), "V");
  assert.equal(plannedStatus(half, 6), "M");
  assert.equal(plannedStatus(cycleWeekday(half, 6), 6), "O");
  const schedule = getEffectiveRates(JSON.parse(JSON.stringify(half)));
  const data = applyBulkUpdate(december, [18,19,20,25], 2026, 12, { schedule });
  assert.deepEqual([18,19,20,25].map(day => data.second[day]), ["V","M","O","P"]);
  assert.equal(summarizeMonth(data,schedule,2026,12).monthlyTotal,139);
});

test("a escala substitui marcações antigas e preserva exceções", () => {
  const data = normalizeMonthData(2026,12);
  data.second[19] = "V";
  data.second[20] = "V";
  data.daySettings["2026-12-21"] = {workStatus:"absence",absence:{paymentType:"paid"}};
  const closed = toggleClosure(data,["2026-12-22"],rates,false);
  const schedule = getEffectiveRates({...settings,weekdays:[1,2,3,4,5,6],halfWeekdays:[6]});
  const updated = applyBulkUpdate(closed,getPeriodDays(2026,12,"second"),2026,12,{schedule});
  assert.deepEqual([16,19,20,21,22,25,26,27].map(day=>updated.second[day]),["V","M","O","P","P","P","M","O"]);
  assert.deepEqual(updated.daySettings["2026-12-21"],data.daySettings["2026-12-21"]);
  assert.deepEqual(updated.first,data.first);
});

test("trocar de modalidade mantém os valores da diária e do meio período", () => {
  const shared = sharedDailySettings({...settings,periodValue:1100});
  assert.equal(shared.dailyValue,100);
  for (const period of ["daily","weekly","fortnightly","monthly"] as const) {
    const saved = JSON.parse(JSON.stringify({...shared,period,dailyValue:120.35,halfDayValue:47.25}));
    const rates = getEffectiveRates(saved);
    assert.equal(rates.fullDay,120.35);
    assert.equal(rates.halfDay,47.25);
    assert.equal(sharedDailySettings(saved).dailyValue,120.35);
  }
});

test("previsão semanal usa domingo meio e segunda, quinta e sábado inteiros", () => {
  const shared = sharedDailySettings({...settings, weekdays:[0,1,4,6], halfWeekdays:[0]});
  const week = estimateSchedule({...shared, period:"weekly"},2026,12,"second",2);
  assert.deepEqual(week,{full:3,partial:1,total:327});
  const half = estimateSchedule(shared,2026,12,"second",2);
  assert.deepEqual(half,{full:7,partial:2,total:748});
});

test("quatro toques no Natal alternam jornada, folga e feriado pendente", () => {
  let data = structuredClone(base);
  for (const [status, value, off] of [["V",94,0],["M",45,0],["O",0,1],["P",0,0]] as const) {
    const current = resolveDay(2026,12,25,data,rates);
    data = applyBulkUpdate(data,[25],2026,12,{status:nextHolidayStatus(current.status),includeHolidays:true});
    const report = buildExportReport(2026,12,JSON.parse(JSON.stringify(data)),rates);
    assert.equal(report.days[24].status,status);
    assert.equal(report.days[24].value,value);
    assert.equal(report.second.daysOff,off);
    assert.equal(report.second.holidays,1);
    assert.equal(report.second.total,1034+value);
  }
});
