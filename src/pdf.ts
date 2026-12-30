import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import regular from "./NexaRegular.ttf?url";
import heavy from "./Nexa-Heavy.ttf?url";
import { reportRange, type Report } from "./report";

const money = (value: number) =>
  value
    .toFixed(2)
    .replace(/\B(?=(\d{3})+\.)/g, ".")
    .replace(/\.(\d{2})$/, ",$1");
const hours = (value: string | number) =>
  typeof value === "number" ? String(Number(value.toFixed(2))) : value;
const days = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
function weekday(date: string) {
  const [day, month, year] = date.split("/").map(Number);
  return days[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

export async function pdf(report: Report) {
  const doc = new jsPDF({ orientation: "landscape", format: "a4", unit: "pt" });
  const expense = report.kind === "expenses";
  const title = expense
    ? "REPORTE DE VIÁTICOS Y FACTURAS POR RANGO"
    : "DISTRIBUCIÓN DE HORAS LABORADAS";
  doc.setProperties({ title, author: "Anxor Ingeniería Costa Rica" });
  doc.setLineHeightFactor(1);
  await Promise.all(
    [
      ["normal", regular],
      ["bold", heavy],
    ].map(async ([style, url]) => {
      const response = await fetch(url);
      if (!response.ok)
        throw new Error("No se pudo cargar la fuente del reporte.");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const file = style + ".ttf";
      doc.addFileToVFS(
        file,
        bytes.reduce((value, byte) => value + String.fromCharCode(byte), ""),
      );
      doc.addFont(file, "Nexa", style);
    }),
  );
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const left = 20,
    right = width - 20,
    available = right - left;
  const { range, filters } = reportRange(report);
  const filterLines = doc
    .setFont("Nexa", "normal")
    .setFontSize(7)
    .splitTextToSize(filters, available);
  const top = (expense ? 78 : 100) + (filterLines.length - 1) * 9;
  const bottom = height - 34;
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    bold = false,
    align: "left" | "center" | "right" = "left",
  ) => {
    doc
      .setFont("Nexa", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(0)
      .text(value, x, y, { align });
  };
  function header() {
    const center = width / 2;
    if (expense) {
      text("ANXOR INGENIERÍA COSTA RICA", left, 33, 13, true);
      text(title, left, 47, 10, true);
      text(range, left, 59, 8);
      text(filterLines.join("\n"), left, 67, 7);
    } else {
      text("ANXOR INGENIERÍA COSTA RICA", center - 38, 33, 13, true, "center");
      text(title, center - 38, 48, 11, true, "center");
      text("Código: ACR.F15.01\nVersión: 4", right, 25, 8, false, "right");
      text("Elaborado por: Operaciones CR", left, 63, 8);
      text("Aprobado por: Gerencia CR", center, 63, 8, false, "center");
      text("Rige a partir de: 01/09/2024", right, 63, 8, false, "right");
      text("Rango de fechas: " + range, left, 77, 8);
      text(filterLines.join("\n"), center, 88, 7, false, "center");
    }
  }
  let y = top;
  function reserve(space: number) {
    if (y + space > bottom) {
      doc.addPage();
      y = top;
    }
  }
  function table(head: string[], body: string[][], widths: number[]) {
    const sum = widths.reduce((a, b) => a + b, 0);
    autoTable(doc, {
      startY: y,
      margin: { top, bottom: 34, left, right: 20 },
      head: [head],
      body,
      theme: "grid",
      rowPageBreak: "avoid",
      columnStyles: Object.fromEntries(
        widths.map((value, index) => [
          index,
          { cellWidth: (available * value) / sum },
        ]),
      ),
      styles: {
        font: "Nexa",
        fontSize: expense ? 6.2 : 6.3,
        cellPadding: { horizontal: 3, vertical: expense ? 3 : 4 },
        textColor: 0,
        fillColor: 255,
        lineColor: expense ? 189 : 224,
        lineWidth: 0.4,
        overflow: "linebreak",
        valign: "top",
      },
      headStyles: {
        fillColor: 224,
        fontStyle: "bold",
        halign: "center",
        minCellHeight: expense ? 22 : 25,
        valign: "middle",
      },
      alternateRowStyles: { fillColor: 255 },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY;
  }

  if (expense) {
    const headings = report.headers.filter((_, i) => i !== 3);
    headings[4] = "Tipo alim.";
    for (const [name, , net, usd] of report.summary) {
      reserve(72);
      doc.setFillColor(55, 71, 79).rect(left, y, available, 24, "F");
      doc
        .setFont("Nexa", "bold")
        .setFontSize(9)
        .setTextColor(255)
        .text(String(name), left + 6, y + 15);
      y += 24;
      const rows = report.rows
        .filter((row) => row[3] === name)
        .map((row) => {
          const cells = row.map((value) => String(value || "-"));
          cells[1] = cells[1].replaceAll("/", "-");
          cells[9] = row[9] === "CRC" ? "Colones" : "Dólares";
          cells[10] = money(Number(row[10]));
          cells[11] = "$" + money(Number(row[11]));
          return cells.filter((_, i) => i !== 3);
        });
      table(
        headings,
        rows,
        [70, 64, 80, 58, 47, 125, 105, 58, 40, 58, 58, 30, 35, 55],
      );
      reserve(24);
      text(
        "Subtotal " +
          name +
          "  |  Colones sin IVA: " +
          money(Number(net)) +
          "  |  Dólares: $" +
          money(Number(usd)),
        left,
        y + 16,
        8,
        true,
      );
      y += 24;
    }
    reserve(78);
    y += 8;
    doc.setFillColor(238, 238, 238).rect(left, y, available, 40, "F");
    const [, gross, net, usd] = report.totals;
    const amount = (value: string | number) =>
      "  |  Colones: " +
      money(Number(value)) +
      "  |  Dólares: $" +
      money(Number(usd));
    text("TOTAL GENERAL CON IVA" + amount(gross), left + 8, y + 16, 9, true);
    text("TOTAL GENERAL SIN IVA" + amount(net), left + 8, y + 28, 9, true);
    const note =
      "Los subtotales y el total sin IVA en colones se calculan dividiendo el importe entre 1,13. El detalle y el total con IVA muestran los importes registrados; los dólares se mantienen sin conversión. En tasa cero se muestra únicamente la cuota del período: la primera vence en la fecha del gasto, las siguientes cada mes (ajustadas al último día si hace falta). La última cuota absorbe el ajuste de centavos.";
    doc
      .setFont("Nexa", "normal")
      .setFontSize(7)
      .text(note, left, y + 51, { maxWidth: available });
  } else {
    const headings = [
      "Usuario",
      "Día",
      "Fecha",
      "Hora\ninicio",
      "Hora\nfin",
      "Jornada",
      "Estado",
      "Fecha\ncreación",
      ...report.headers.slice(7, 10),
      "Ord.",
      "Extras",
      "Dobles",
      "Triples",
      "Acum.",
      "Total",
    ];
    const rows = report.rows.map((row) => [
      String(row[0]),
      weekday(String(row[1])),
      ...row.slice(1).map(hours),
    ]);
    table(
      headings,
      rows,
      [75, 36, 46, 30, 30, 36, 47, 46, 65, 133, 60, 34, 28, 28, 28, 37, 30],
    );
    reserve(68);
    y += 10;
    table(
      ["TOTALES", ...report.summaryHeaders.slice(1, -1), "Total"],
      [["", ...report.totals.slice(1).map(hours)]],
      [130, 138, 88, 102, 95, 155, 94],
    );
    text(
      "Las horas acumuladas ya están incluidas en las ordinarias; no se suman nuevamente al total.",
      left,
      y + 12,
      7,
    );
    y += 18;
    reserve(60 + Math.min(8, report.summary.length) * 15);
    text("RESUMEN DE HORAS POR ORDEN DE COMPRA", left, y + 16, 10, true);
    y += 24;
    table(
      [
        "Orden de compra",
        "H. ordinarias",
        "H. extras",
        "H. dobles",
        "H. triples",
        "H. acumuladas",
        "Total horas",
      ],
      [...report.summary, report.totals].map((row) => row.map(hours)),
      [443, 76, 44, 52, 52, 77, 58],
    );
  }
  const total = doc.getNumberOfPages();
  const unit = expense ? "movimiento" : "registro";
  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    header();
    text(
      report.rows.length + " " + unit + (report.rows.length === 1 ? "" : "s"),
      left,
      height - 22,
      7,
    );
    text(
      "Página " + page + " de " + total,
      right,
      height - 22,
      7,
      false,
      "right",
    );
  }
  return doc.output("blob");
}
