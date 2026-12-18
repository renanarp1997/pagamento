import logo from "@/logo.png";
import { calendarRowHeight, contentBottom, weekdayInsight } from "./report-layout";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatCurrency } from "@/lib/format";
import type { DayEntry, ExportReport } from "@/lib/export";

type Pdf = jsPDF;
type RGB = [number, number, number];

const C = {
  ink: [15, 23, 42] as RGB,
  muted: [100, 116, 139] as RGB,
  line: [226, 232, 240] as RGB,
  soft: [248, 250, 252] as RGB,
  green: [5, 150, 105] as RGB,
  greenSoft: [236, 253, 245] as RGB,
  yellow: [217, 119, 6] as RGB,
  yellowSoft: [255, 251, 235] as RGB,
  white: [255, 255, 255] as RGB
};

const PAGE_W = 210;
const M = 16;
const CONTENT_W = PAGE_W - M * 2;

export async function generatePremiumPdf(report: ExportReport) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const generated = new Date();
  const stats = calculateStatistics(report);

  const image = new Image();
  image.src = logo.src;
  await image.decode();
  drawHeader(pdf, report, generated, image);
  drawHero(pdf, report, 48);
  drawSummaryCards(pdf, report, 91);
  drawPeriodCards(pdf, report, 150);
  drawCalendar(pdf, report, 215);

  pdf.addPage();
  drawSectionHeading(pdf, "Registro de trabalho", "Detalhamento diário de pagamentos", 15);
  drawWorkLog(pdf, report, 25);

  pdf.addPage();
  drawSectionHeading(pdf, "Análise financeira", report.monthYear, 14);
  drawPaymentBreakdown(pdf, report, 24);
  drawStatistics(pdf, report, stats, 85);
  drawCharts(pdf, report, stats, 153);
  drawInsights(pdf, report, stats, 241);
  addFooters(pdf, generated);
  return pdf;
}

function drawHeader(pdf: Pdf, report: ExportReport, generated: Date, image: HTMLImageElement) {
  pdf.setFillColor(...C.ink);
  pdf.roundedRect(M, 14, CONTENT_W, 26, 4, 4, "F");
  pdf.addImage(image, "PNG", M + 5, 20, 14, 14, "one-blond", "FAST");
  pdf.setTextColor(...C.white);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("ONE BLOND", 39, 24);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(203, 213, 225);
  pdf.text("Relatório Financeiro", 39, 31);

  pdf.setFontSize(7);
  pdf.text(`${report.monthName}  •  ${report.year}`, 186, 25, { align: "right" });
  pdf.text(`Gerado em ${formatDate(generated)} às ${formatTime(generated)}`, 186, 31, { align: "right" });

}

function drawHero(pdf: Pdf, report: ExportReport, y: number) {
  card(pdf, M, y, CONTENT_W, 35, C.greenSoft);
  label(pdf, "TOTAL DO MÊS", M + 8, y + 9, C.green);
  text(pdf, formatCurrency(report.monthlyTotal), M + 8, y + 23, 25, "bold", C.green, "left", 98);
  text(pdf, `${report.monthly.attended} de ${report.monthly.expected} dias previstos`, 186, y + 13, 9, "bold", C.ink, "right");
  text(pdf, `${report.monthlyWorkedPercentage}%`, 186, y + 22, 14, "bold", C.green, "right");
  progress(pdf, 126, y + 27, 60, report.monthlyWorkedPercentage, C.green);
}

function drawSummaryCards(pdf: Pdf, report: ExportReport, y: number) {
  drawSectionHeading(pdf, "Resumo executivo", "Visão consolidada do mês", y);
  const full = report.first.fullDays + report.second.fullDays;
  const half = report.first.halfDays + report.second.halfDays;
  const off = report.first.daysOff + report.second.daysOff;
  const cards = [
    { title: "Dias inteiros", value: String(full), detail: `${full} inteiros`, total: formatCurrency(report.monthly.fullTotal), tone: C.green },
    { title: "Meios períodos", value: String(half), detail: `${half} meios`, total: formatCurrency(report.monthly.halfTotal), tone: C.yellow },
    { title: "Dias de folga", value: String(off), detail: "Folgas registradas", total: "", tone: C.muted },
    { title: "Média diária", value: formatCurrency(report.monthlyAvgPerWorkedDay), detail: "Por dia trabalhado", total: "", tone: C.ink }
  ];
  const gap = 3;
  const w = (CONTENT_W - gap * 3) / 4;
  cards.forEach((item, index) => {
    const x = M + index * (w + gap);
    card(pdf, x, y + 10, w, 42);
    pdf.setFillColor(...item.tone);
    pdf.circle(x + 7, y + 18, 2.2, "F");
    label(pdf, item.title, x + 12, y + 19.5, C.muted);
    text(pdf, item.value, x + 6, y + 31, index === 3 ? 13 : 18, "bold", C.ink, "left", w - 12);
    text(pdf, item.detail, x + 6, y + 38, 7, "normal", C.muted);
    if (item.total) text(pdf, item.total, x + 6, y + 47, 9, "bold", item.tone, "left", w - 12);
  });
}

function drawPeriodCards(pdf: Pdf, report: ExportReport, y: number) {
  drawSectionHeading(pdf, "Detalhes por quinzena", "Comparativo de produtividade e receita", y);
  const gap = 5;
  const w = (CONTENT_W - gap) / 2;
  [
    { name: "Primeira Quinzena", summary: report.first },
    { name: "Segunda Quinzena", summary: report.second }
  ].forEach((period, index) => {
    const x = M + index * (w + gap);
    card(pdf, x, y + 10, w, 48);
    text(pdf, period.name, x + 7, y + 20, 10, "bold", C.ink, "left", 32);
    text(pdf, formatCurrency(period.summary.total), x + w - 7, y + 20, 12, "bold", C.green, "right", w - 49);
    const items = [
      ["Trabalhados", String(period.summary.workedDays)],
      ["Inteiros", String(period.summary.fullDays)],
      ["Meios", String(period.summary.halfDays)],
      ["Folgas", String(period.summary.daysOff)]
    ];
    items.forEach(([key, value], row) => {
      const col = row % 2;
      const line = Math.floor(row / 2);
      const ix = x + 7 + col * 39;
      label(pdf, key, ix, y + 30 + line * 10, C.muted);
      text(pdf, value, ix + 31, y + 30 + line * 10, 8, "bold", C.ink, "right");
    });
    progress(pdf, x + 7, y + 51, w - 14, period.summary.workedPercentage, C.green);
  });
}

function drawCalendar(pdf: Pdf, report: ExportReport, y: number) {
  drawSectionHeading(pdf, "Calendário do mês", "Verde: inteiro  •  Amarelo: meio período  •  Cinza: sem trabalho", y);
  const cellW = CONTENT_W / 7;
  const startDay = new Date(report.year, report.month - 1, 1).getDay();
  const cellH = calendarRowHeight(y, startDay, report.days.length);
  const weekdays = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
  weekdays.forEach((day, index) => label(pdf, day, M + index * cellW + cellW / 2, y + 10, C.muted, "center"));
  report.days.forEach((entry) => {
    const position = startDay + entry.day - 1;
    const col = position % 7;
    const row = Math.floor(position / 7);
    const x = M + col * cellW + 1;
    const cy = y + 14 + row * cellH;
    const fill = entry.status === "V" ? C.greenSoft : entry.status === "M" ? C.yellowSoft : C.soft;
    card(pdf, x, cy, cellW - 2, cellH - 1, fill, 2);
    text(pdf, String(entry.day).padStart(2, "0"), x + 4, cy + cellH / 2 + 0.5, 8, "bold", C.ink);
    pdf.setFillColor(...(entry.status === "V" ? C.green : entry.status === "M" ? C.yellow : C.muted));
    pdf.circle(x + cellW - 7, cy + cellH / 2 - 0.5, 1.5, "F");
  });
}

function drawWorkLog(pdf: Pdf, report: ExportReport, y: number) {
  autoTable(pdf, {
    startY: y,
    margin: { left: M, right: M, top: 16, bottom: pdf.internal.pageSize.getHeight() - contentBottom },
    rowPageBreak: "avoid",
    showHead: "everyPage",
    head: [["Data", "Dia", "Status / detalhes", "Pagamento"]],
    body: report.days.map((day) => [day.date, day.weekday, [day.statusLabel, ...(day.details ?? [])].join(" — "), formatCurrency(day.value)]),
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8, overflow: "linebreak", cellPadding: { horizontal: 2, vertical: 1.5 }, textColor: C.ink },
    headStyles: { fillColor: C.ink, textColor: C.white, fontStyle: "bold" },
    alternateRowStyles: { fillColor: C.soft },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { cellWidth: 14 },
      2: { cellWidth: CONTENT_W - 25 - 14 - 39 },
      3: { cellWidth: 39, halign: "right", fontStyle: "bold", textColor: C.green }
    },
    didParseCell: (hook) => {
      if (hook.column.index === 3) {
        hook.cell.styles.halign = "right";
        if (String(hook.cell.raw).length > 17) hook.cell.styles.fontSize = 7;
      }
      if (hook.section === "body" && hook.column.index === 2) {
        const value = String(hook.cell.raw);
        hook.cell.styles.textColor = value === "Inteiro" ? C.green : value === "Meio" ? C.yellow : C.muted;
        hook.cell.styles.fontStyle = value.length > 24 ? "normal" : "bold";
      }
    }
  });
}

function drawPaymentBreakdown(pdf: Pdf, report: ExportReport, y: number) {
  const full = report.first.fullDays + report.second.fullDays;
  const half = report.first.halfDays + report.second.halfDays;
  const off = report.first.daysOff + report.second.daysOff;
  card(pdf, M, y, CONTENT_W, 55);
  text(pdf, "Composição do pagamento", M + 8, y + 11, 11, "bold", C.ink);
  [
    ["Dias inteiros", `${full} inteiros`, formatCurrency(report.monthly.fullTotal)],
    ["Meios períodos", `${half} meios`, formatCurrency(report.monthly.halfTotal)],
    ["Outros pagamentos", `${off} folgas e demais registros`, formatCurrency(report.monthly.otherTotal)]
  ].forEach((row, index) => {
    const ry = y + 22 + index * 8;
    text(pdf, row[0], M + 8, ry, 8, "normal", C.muted);
    text(pdf, row[1], M + 82, ry, 8, "normal", C.ink);
    text(pdf, row[2], 186, ry, 9, "bold", C.ink, "right");
  });
  pdf.setDrawColor(...C.line);
  pdf.line(M + 8, y + 44, 186, y + 44);
  text(pdf, "TOTAL", M + 8, y + 51, 9, "bold", C.ink);
  text(pdf, formatCurrency(report.monthlyTotal), 186, y + 51, 13, "bold", C.green, "right");
}

type Statistics = ReturnType<typeof calculateStatistics>;

function drawStatistics(pdf: Pdf, report: ExportReport, stats: Statistics, y: number) {
  drawSectionHeading(pdf, "Indicadores do mês", "Indicadores de ritmo, frequência e eficiência", y);
  const metrics = [
    ["Dias trabalhados", String(report.monthlyWorkedDays)],
    ["Percentual trabalhado", `${report.monthlyWorkedPercentage}%`],
    ["Receita / dia trabalhado", formatCurrency(report.monthlyAvgPerWorkedDay)],
    ["Receita / dia calendário", formatCurrency(report.monthlyAvgPerCalendarDay)],
    ["Dias seguidos de trabalho", `${stats.longestWork} dias`],
    ["Dias seguidos de folga", `${stats.longestBreak} dias`],
    ["Sextas trabalhadas", String(stats.weekdayCounts[5])],
    ["Sábados e domingos", String(stats.weekdayCounts[0] + stats.weekdayCounts[6])]
  ];
  const w = (CONTENT_W - 9) / 4;
  metrics.forEach(([name, value], index) => {
    const col = index % 4;
    const row = Math.floor(index / 4);
    const x = M + col * (w + 3);
    const my = y + 10 + row * 28;
    card(pdf, x, my, w, 24);
    text(pdf, name.toUpperCase(), x + 4, my + 7, 6.5, "bold", C.muted, "left", w - 8);
    text(pdf, value, x + 4, my + 17, 12, "bold", C.ink, "left", w - 8);
  });
}

function drawCharts(pdf: Pdf, report: ExportReport, stats: Statistics, y: number) {
  drawSectionHeading(pdf, "Visualizações", "Distribuição de atividade e receita", y);
  const w = (CONTENT_W - 6) / 3;
  drawWeekdayBars(pdf, M, y + 10, w, 70, stats.weekdayCounts);
  drawDistribution(pdf, M + w + 3, y + 10, w, 70, report);
  drawIncomeComparison(pdf, M + (w + 3) * 2, y + 10, w, 70, report);
}

function drawWeekdayBars(pdf: Pdf, x: number, y: number, w: number, h: number, counts: number[]) {
  card(pdf, x, y, w, h);
  text(pdf, "Trabalho por dia", x + 6, y + 10, 9, "bold", C.ink);
  const max = Math.max(...counts, 1);
  counts.forEach((count, index) => {
    const by = y + 18 + index * 6.5;
    label(pdf, ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][index], x + 6, by + 3, C.muted);
    progress(pdf, x + 15, by, w - 26, (count / max) * 100, C.green, 2.8);
    text(pdf, String(count), x + w - 6, by + 3, 7, "bold", C.ink, "right");
  });
}

function drawDistribution(pdf: Pdf, x: number, y: number, w: number, h: number, report: ExportReport) {
  card(pdf, x, y, w, h);
  text(pdf, "Distribuição", x + 6, y + 10, 9, "bold", C.ink);
  const values = [
    ["Inteiros", report.first.fullDays + report.second.fullDays, C.green],
    ["Meios", report.first.halfDays + report.second.halfDays, C.yellow],
    ["Sem trabalho", report.monthlyTotalDays - report.monthlyWorkedDays, C.muted]
  ] as const;
  let start = 0;
  values.forEach((item) => {
    const end = start + (item[1] / report.monthlyTotalDays) * Math.PI * 2;
    drawArc(pdf, x + w / 2, y + 31, 13, start, end, item[2]);
    start = end;
  });
  values.forEach((item, index) => {
    pdf.setFillColor(...item[2]);
    pdf.circle(x + 8, y + 50 + index * 6, 1.5, "F");
    text(pdf, item[0], x + 12, y + 52 + index * 6, 7, "normal", C.muted);
    text(pdf, String(item[1]), x + w - 6, y + 52 + index * 6, 7, "bold", C.ink, "right");
  });
}

function drawIncomeComparison(pdf: Pdf, x: number, y: number, w: number, h: number, report: ExportReport) {
  card(pdf, x, y, w, h);
  text(pdf, "Receita por período", x + 6, y + 10, 9, "bold", C.ink);
  const max = Math.max(report.first.total, report.second.total, 1);
  [
    ["1ª quinzena", report.first.total],
    ["2ª quinzena", report.second.total]
  ].forEach(([name, raw], index) => {
    const value = Number(raw);
    const bx = x + 10 + index * 23;
    const barH = (value / max) * 30;
    pdf.setFillColor(...C.green);
    pdf.roundedRect(bx, y + 47 - barH, 14, barH, 2, 2, "F");
    text(pdf, formatCurrency(value), bx + 7, y + 53, 6.5, "bold", C.ink, "center", 21);
    label(pdf, String(name), bx + 7, y + 61, C.muted, "center");
  });
}

function drawInsights(pdf: Pdf, report: ExportReport, stats: Statistics, y: number) {
  const { first, second, monthly } = report;
  const comparison = first.total === second.total
    ? "As duas quinzenas geraram a mesma receita."
    : "A " + (first.total > second.total ? "primeira" : "segunda") + " quinzena gerou mais receita.";
  card(pdf, M, y, CONTENT_W, 34, C.greenSoft);
  text(pdf, "Destaques do mês", M + 6, y + 8, 10, "bold", C.green);
  text(pdf, weekdayInsight(stats.weekdayCounts), M + 6, y + 15, 9, "bold", C.ink, "left", CONTENT_W - 12);
  text(pdf, comparison + " Presença de " + monthly.workedPercentage + "% nos dias previstos.", M + 6, y + 22, 8, "normal", C.ink);
  text(pdf, "Faltas: " + monthly.absences + "   •   Feriados: " + monthly.holidays + "   •   Pendentes: " + monthly.pending +
    "   •   Dias previstos: " + monthly.expected, M + 6, y + 29, 8, "normal", C.muted);
}

function calculateStatistics(report: ExportReport) {
  const weekdayCounts = Array(7).fill(0) as number[];
  let longestWork = 0;
  let longestBreak = 0;
  let work = 0;
  let rest = 0;
  report.days.forEach((day) => {
    const worked = day.status === "V" || day.status === "M";
    if (worked) {
      weekdayCounts[new Date(report.year, report.month - 1, day.day).getDay()] += 1;
      work += 1;
      rest = 0;
      longestWork = Math.max(longestWork, work);
    } else {
      rest = day.statusLabel === "Folga" ? rest + 1 : 0;
      work = 0;
      longestBreak = Math.max(longestBreak, rest);
    }
  });
  return { weekdayCounts, longestWork, longestBreak };
}

function addFooters(pdf: Pdf, generated: Date) {
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(...C.line);
    pdf.line(M, 282, 194, 282);
    text(pdf, `Gerado automaticamente por One Blond  •  ${formatDate(generated)} ${formatTime(generated)}`, M, 288, 6.5, "normal", C.muted);
    text(pdf, "Relatório Financeiro Confidencial", 105, 288, 6.5, "normal", C.muted, "center");
    text(pdf, `Página ${page} de ${pages}`, 194, 288, 6.5, "bold", C.muted, "right");
  }
}

function drawSectionHeading(pdf: Pdf, title: string, subtitle: string, y: number) {
  text(pdf, title, M, y + 3, 11, "bold", C.ink);
  text(pdf, subtitle, PAGE_W - M, y + 3, 7, "normal", C.muted, "right");
}

function card(pdf: Pdf, x: number, y: number, w: number, h: number, fill: RGB = C.white, radius = 3) {
  pdf.setFillColor(...fill);
  pdf.setDrawColor(...C.line);
  pdf.setLineWidth(0.2);
  pdf.roundedRect(x, y, w, h, radius, radius, "FD");
}

function progress(pdf: Pdf, x: number, y: number, w: number, percentage: number, color: RGB, h = 3.2) {
  pdf.setFillColor(...C.line);
  pdf.roundedRect(x, y, w, h, h / 2, h / 2, "F");
  if (percentage > 0) {
    pdf.setFillColor(...color);
    pdf.roundedRect(x, y, Math.max(h, w * Math.min(100, percentage) / 100), h, h / 2, h / 2, "F");
  }
}

function label(pdf: Pdf, value: string, x: number, y: number, color: RGB, align: "left" | "center" | "right" = "left") {
  text(pdf, value.toUpperCase(), x, y, 6.5, "bold", color, align);
}

function text(pdf: Pdf, value: string, x: number, y: number, size: number, weight: "normal" | "bold", color: RGB, align: "left" | "center" | "right" = "left", maxWidth = CONTENT_W) {
  pdf.setFont("helvetica", weight);
  pdf.setFontSize(size);
  const width = pdf.getTextWidth(value);
  if (width > maxWidth) pdf.setFontSize(size * maxWidth / width);
  pdf.setTextColor(...color);
  pdf.text(value, x, y, { align });
}

function drawArc(pdf: Pdf, cx: number, cy: number, radius: number, start: number, end: number, color: RGB) {
  if (end <= start) return;
  pdf.setLineCap("round");
  const steps = Math.max(2, Math.ceil((end - start) * 16));
  pdf.setDrawColor(...color);
  pdf.setLineWidth(4);
  for (let index = 0; index < steps; index += 1) {
    const a = start + ((end - start) * index) / steps;
    const b = start + ((end - start) * (index + 1)) / steps;
    pdf.line(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, cx + Math.cos(b) * radius, cy + Math.sin(b) * radius);
  }
  pdf.setLineCap("butt");
  pdf.setLineWidth(0.2);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("pt-BR").format(date);
}

function formatTime(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export type { DayEntry };
