import { summarizeMonth } from "../lib/payments.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { buildAnnualSummary } from "../lib/annual-summary.ts";
import { parseBackupFile, HISTORY_KEY, createBackup, importBackup, migrateBackup, SETTINGS_KEY, type StorageLike } from "../lib/backup.ts";
import { applyBulkUpdate, clearCalendarDays, duplicateMonthData, matchesSavedMonth } from "../lib/data-actions.ts";
import type { MonthData } from "../types/payment.ts";

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const month: MonthData = {
  first: { 1: "V", 2: "M" },
  second: { 16: "O" },
  daySettings: {
    "2026-07-01": { workStatus: "full", observation: "Cliente pediu hora extra" },
    "2026-07-02": { workStatus: "absence", absence: { paymentType: "unpaid", reason: "Consulta" } },
    "2026-07-16": { workStatus: "off", holiday: { isHoliday: true, name: "Feriado local", workedStatus: "not_worked", paymentType: "unpaid" } }
  }
};

test("Undo restaura exatamente o estado anterior à limpeza", () => {
  const previous = structuredClone(month);
  const cleared = clearCalendarDays(month, [1, 2], 2026, 7);
  assert.equal(cleared.first[1], "P");
  assert.equal(cleared.daySettings["2026-07-01"], undefined);
  assert.deepEqual(previous, month);
});

test("backup completo inclui calendário, configurações, histórico e preferências", () => {
  const storage = new MemoryStorage();
  storage.setItem("payments-2026-07", JSON.stringify(month));
  storage.setItem(SETTINGS_KEY, JSON.stringify({ period: "daily", dailyValue: 94, halfDayValue: 45, periodValue: 94, workDaysPerPeriod: 1 }));
  storage.setItem("quinzena-payment-history-v1", JSON.stringify([{ id: "1" }]));
  storage.setItem("quinzena-theme", "dark");
  const backup = createBackup(storage, new Date("2026-07-30T12:00:00Z"));
  assert.equal(backup.calendarEntries.length, 1);
  assert.equal(backup.history.length, 1);
  assert.equal(backup.customHolidays.length, 1);
  assert.equal(backup.preferences.theme, "dark");
});

test("importação mescla sem apagar dados atuais", () => {
  const storage = new MemoryStorage();
  storage.setItem("payments-2026-07", JSON.stringify({ ...month, first: { 1: "O", 2: "V" } }));
  const backup = createBackup(Object.assign(new MemoryStorage(), {}));
  backup.calendarEntries = [{ key: "payments-2026-07", year: 2026, month: 7, data: month }];
  importBackup(storage, backup, "merge");
  const merged = JSON.parse(storage.getItem("payments-2026-07")!) as MonthData;
  assert.equal(merged.first[1], "V");
  assert.equal(merged.first[2], "V");
});

test("substituição remove dados antigos do One Blond", () => {
  const storage = new MemoryStorage();
  storage.setItem("payments-2025-01", JSON.stringify(month));
  const backup = createBackup(new MemoryStorage());
  backup.calendarEntries = [{ key: "payments-2026-07", year: 2026, month: 7, data: month }];
  importBackup(storage, backup, "replace");
  assert.equal(storage.getItem("payments-2025-01"), null);
  assert.ok(storage.getItem("payments-2026-07"));
});

test("migração aceita formato antigo sem apagar o conteúdo", () => {
  const migrated = migrateBackup({ application: "One Blond", backupVersion: 0, months: [{ key: "payments-2026-07", year: 2026, month: 7, data: month }] });
  assert.equal(migrated.backupVersion, 1);
  assert.equal(migrated.calendarEntries.length, 1);
});

test("busca e filtros encontram observação, falta e feriado", () => {
  assert.equal(matchesSavedMonth(month, "julho 2026", "hora extra", []), true);
  assert.equal(matchesSavedMonth(month, "julho 2026", "consulta", ["absence"]), true);
  assert.equal(matchesSavedMonth(month, "julho 2026", "feriado local", ["holiday"]), true);
  assert.equal(matchesSavedMonth(month, "julho 2026", "inexistente", []), false);
});

test("seleção múltipla aplica status, observação e valor", () => {
  const updated = applyBulkUpdate(month, [1, 2], 2026, 7, { status: "V", observation: "Equipe A", finalValue: 120 }, "agora");
  assert.equal(updated.first[2], "V");
  assert.equal(updated.daySettings["2026-07-01"].observation, "Equipe A");
  assert.deepEqual(updated.daySettings["2026-07-02"].valueOverride, { type: "final_value", value: 120 });
});

test("duplicação remapeia datas e respeita os dias do destino", () => {
  const target: MonthData = { first: { 1: "O", 2: "O" }, second: { 16: "O" }, daySettings: {} };
  const duplicated = duplicateMonthData(month, target, 2026, 8);
  assert.equal(duplicated.first[1], "V");
  assert.ok(duplicated.daySettings["2026-08-01"]);
  assert.equal(duplicated.daySettings["2026-07-01"], undefined);
});

test("resumo anual calcula totais, média e extremos", () => {
  const summary = buildAnnualSummary([
    { month: 1, total: 100, workedDays: 2, absences: 1, holidays: 0 },
    { month: 2, total: 300, workedDays: 4, absences: 0, holidays: 1 }
  ]);
  assert.equal(summary.total, 400);
  assert.equal(summary.average, 200);
  assert.equal(summary.highest?.month, 2);
  assert.equal(summary.lowest?.month, 1);
});

test("mesclagem conserva tarifas do backup e dias fechados locais", () => {
  const local = new MemoryStorage();
  const exported = new MemoryStorage();
  const key = "payments-2026-07";
  const settings = {period:"daily", dailyValue:94, halfDayValue:45, periodValue:94, workDaysPerPeriod:1};
  exported.setItem(SETTINGS_KEY, JSON.stringify(settings));
  exported.setItem(key, JSON.stringify(month));
  local.setItem(SETTINGS_KEY, JSON.stringify({...settings,dailyValue:200}));
  const closed = {"2026-07-02":{fullDay:80,halfDay:40}};
  local.setItem(key, JSON.stringify({first:{2:"V"},second:{},daySettings:{},closed}));
  importBackup(local, migrateBackup(createBackup(exported)), "merge");
  const data = JSON.parse(local.getItem(key)!);
  assert.deepEqual(data.closed,closed);
  assert.equal(summarizeMonth(data,{fullDay:200,halfDay:100},2026,7).monthlyTotal,174);
});

test("backup corrompido não deve substituir os registros", () => {
  assert.throws(()=>migrateBackup({application:"One Blond",calendarEntries:[{}]}));
  assert.throws(()=>migrateBackup({application:"One Blond",backupVersion:999}));
});

test("importação rejeita chave repetida, data fora do mês, valor negativo e histórico inválido", () => {
  const storage = new MemoryStorage();
  storage.setItem("payments-2026-07",JSON.stringify(month));
  const backup = createBackup(storage);
  assert.throws(()=>migrateBackup({...backup,history:[null]}));
  assert.throws(()=>migrateBackup({...backup,calendarEntries:[...backup.calendarEntries,...backup.calendarEntries]}));
  backup.calendarEntries[0].data.second[32]="V";
  assert.throws(()=>migrateBackup(backup));
  delete backup.calendarEntries[0].data.second[32];
  backup.calendarEntries[0].data.daySettings["2026-07-01"].valueOverride={type:"final_value",value:-1};
  assert.throws(()=>migrateBackup(backup));
});

test("mesclar duas vezes não duplica versões nem altera pagamento local de feriado", () => {
  const local = new MemoryStorage();
  const imported = new MemoryStorage();
  const key="payments-2026-07";
  local.setItem(key,JSON.stringify(month));
  const data=structuredClone(month);
  data.daySettings["2026-07-16"].holiday!.paymentType="double";
  imported.setItem(key,JSON.stringify(data));
  imported.setItem("quinzena-payment-history-v1",JSON.stringify([{id:"v1",year:2026,month:7,createdAt:new Date().toISOString(),action:"Registro",before:data}]));
  const backup=migrateBackup(createBackup(imported));
  importBackup(local,backup,"merge");
  importBackup(local,backup,"merge");
  const result=createBackup(local);
  assert.equal(result.history.length,1);
  assert.equal(result.calendarEntries[0].data.daySettings["2026-07-16"].holiday?.paymentType,"unpaid");
});

test("falha por falta de espaço durante substituição recupera dados anteriores", () => {
  const local = new MemoryStorage();
  local.setItem("payments-2026-07",JSON.stringify(month));
  const before = local.getItem("payments-2026-07");
  const write = local.setItem.bind(local);
  local.setItem=(key,value)=>{if(key==="quinzena-payment-history-v1")throw Error("quota"); write(key,value)};
  assert.throws(()=>importBackup(local,createBackup(new MemoryStorage()),"replace"));
  assert.equal(local.getItem("payments-2026-07"),before);
});

test("restauração completa preserva a escala, os valores originais e as versões", () => {
  const original = new MemoryStorage();
  const settings = {period:"weekly",rateBasis:"daily",dailyValue:100.25,halfDayValue:42.75,
    periodValue:100.25,workDaysPerPeriod:1,weekdays:[0,1,4,6],halfWeekdays:[0,6]};
  const rates = {fullDay:94,halfDay:45,weekdays:[1,2,3,4,5],halfWeekdays:[5]};
  const data = {...month,closed:{"2026-07-01":rates},savedRates:{"2026-07-02":rates}};
  original.setItem("payments-2026-07", JSON.stringify(data));
  original.setItem(SETTINGS_KEY, JSON.stringify(settings));
  original.setItem("quinzena-theme","dark");
  original.setItem(HISTORY_KEY, JSON.stringify([{id:"antigo",action:"Edição",before:data,beforeRates:rates,year:2026,month:7,createdAt:new Date().toISOString()}]));
  const backup = createBackup(original);
  const parsed = parseBackupFile("\uFEFF"+JSON.stringify(backup));
  const restored = new MemoryStorage();
  importBackup(restored,parsed,"replace");
  assert.equal(importBackup(restored,parsed,"merge"),0);
  assert.deepEqual(createBackup(restored,new Date(backup.exportedAt)),backup);
});

test("conflitos mantêm os dias locais e guardam uma única cópia da versão importada", () => {
  const local = new MemoryStorage();
  const remote = new MemoryStorage();
  const key = "payments-2026-07";
  const locked = {"2026-07-01":{fullDay:94,halfDay:45}};
  local.setItem(key, JSON.stringify({first:{1:"V",2:"P",3:"O"},second:{},daySettings:{},closed:locked}));
  remote.setItem(key, JSON.stringify({first:{1:"M",2:"M",3:"V"},second:{},daySettings:{},closed:{"2026-07-01":{fullDay:200,halfDay:80}}}));
  const backup = createBackup(remote);
  assert.equal(importBackup(local,backup,"merge"),2);
  importBackup(local,backup,"merge");
  const result = createBackup(local);
  assert.deepEqual(result.calendarEntries[0].data.first,{1:"V",2:"M",3:"O"});
  assert.deepEqual(result.calendarEntries[0].data.closed,locked);
  assert.equal(result.history.length,1);
  assert.deepEqual((result.history[0] as {before:MonthData}).before,backup.calendarEntries[0].data);
});

test("arquivos truncados, incompletos ou com escala inválida não podem apagar dados", () => {
  const local = new MemoryStorage();
  local.setItem("payments-2026-07",JSON.stringify(month));
  const backup = createBackup(local);
  for (const raw of ["{", "[]", "null", JSON.stringify({...backup,history:undefined}),
    JSON.stringify({...backup,backupVersion:undefined}), JSON.stringify({...backup,preferences:{theme:"xxx"}})]) {
    assert.throws(()=>parseBackupFile(raw));
  }
  for (const halfWeekdays of [[1,1],[6]]) {
    assert.throws(()=>importBackup(local,{...backup,settings:{period:"daily",dailyValue:94,halfDayValue:45,
      periodValue:94,workDaysPerPeriod:1,weekdays:[1,2],halfWeekdays}},"replace"));
  }
  assert.throws(()=>importBackup(local, createBackup(new MemoryStorage()),"replace"));
  assert.deepEqual(createBackup(local).calendarEntries,backup.calendarEntries);
});

test("identificadores iguais só podem ser deduplicados quando o conteúdo coincide", () => {
  const backup = createBackup(new MemoryStorage());
  const item = {id:"hist",action:"Teste",year:2026,month:7,createdAt:new Date().toISOString(),before:month};
  assert.equal(migrateBackup({...backup,history:[item,item]}).history.length,1);
  assert.throws(()=>migrateBackup({...backup,history:[item,{...item,action:"Outra alteração"}]}));
});
