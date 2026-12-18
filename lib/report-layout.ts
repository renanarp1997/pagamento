export const contentBottom = 275;

export function calendarRowHeight(top: number, startDay: number, days: number) {
  return (contentBottom - top - 14) / Math.ceil((startDay + days) / 7);
}

export function weekdayInsight(counts: number[]) {
  const peak = Math.max(...counts);
  if (!peak) return "Nenhum dia trabalhado.";
  const names = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const leaders = names.filter((_, i) => counts[i] === peak);
  const list = new Intl.ListFormat("pt-BR").format(leaders);
  return (leaders.length > 1 ? "Empate entre " : "Dia mais frequente — ") + list +
    " (" + peak + (peak === 1 ? " registro" : " registros") + (leaders.length > 1 ? " por dia)." : ").");
}
