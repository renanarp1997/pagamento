import test from "node:test";
import assert from "node:assert/strict";
import { calendarRowHeight, contentBottom, weekdayInsight } from "../lib/report-layout.ts";

test("calendários de quatro a seis linhas preservam a margem até o rodapé", () => {
  for (let day = 0; day < 7; day++) {
    for (let length = 28; length <= 31; length++) {
      const rows = Math.ceil((day + length) / 7);
      const height = calendarRowHeight(215, day, length);
      assert.ok(height > 7);
      assert.ok(215 + 14 + rows * height <= contentBottom + 0.001);
      assert.ok(282 - contentBottom >= 7);
    }
  }
});

test("destaques listam os dias empatados sem inventar um vencedor", () => {
  assert.match(weekdayInsight([0, 2, 2, 0, 1, 0, 0]), /Empate entre segunda e terça/);
  assert.match(weekdayInsight([1, 1, 1, 1, 1, 1, 1]), /domingo, segunda, terça, quarta, quinta, sexta e sábado/);
  assert.match(weekdayInsight([0, 0, 0, 0, 0, 0, 1]), /frequente — sábado/);
  assert.equal(weekdayInsight([0, 0, 0, 0, 0, 0, 0]), "Nenhum dia trabalhado.");
});
