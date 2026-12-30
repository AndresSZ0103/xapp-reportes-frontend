import type { Report } from "./report";
import type { Row, CellObject } from "write-excel-file/browser";

import { reportRange } from "./report";

async function excel(report: Report) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const expense = report.kind === "expenses";
  const { range, filters } = reportRange(report);
  function sheet(
    name: string,
    title: string,
    note: string,
    headers: string[],
    rows: Report["rows"],
    widths: number[],
  ) {
    const common = {
      fontFamily: "Calibri",
      fontSize: 11,
      wrap: true,
      alignVertical: "top",
      textColor: "#10234A",
    } as const;
    const merged = (value: string, heading = false): Row => [
      {
        ...common,
        value,
        columnSpan: headers.length,
        height: heading ? 28 : 36,
        fontSize: heading ? 16 : 11,
        fontWeight: heading ? "bold" : undefined,
      },
      ...Array(headers.length - 1).fill(null),
    ];
    const data: Row[] = [
      merged(title, true),
      merged(range + " · " + filters),
      merged(note),
      headers.map((value) => ({
        ...common,
        value,
        fontWeight: "bold",
        height: 32,
        backgroundColor: "#10234A",
        textColor: "#FFFFFF",
      })),
      ...rows.map((row, index) =>
        row.map((value, col): CellObject | null => {
          const style = {
            ...common,
            backgroundColor: index % 2 === 0 ? "#F1F5F9" : undefined,
          };
          if (
            name === "Detalle" &&
            (col === 1 || (!expense && col === 6)) &&
            value !== "-"
          ) {
            const [day, month, year] = String(value).split("/").map(Number);
            return {
              ...style,
              value: new Date(Date.UTC(year, month - 1, day)),
              format: "dd/mm/yyyy",
            };
          }
          if (typeof value === "number")
            return {
              ...style,
              value,
              align: "right",
              format:
                expense && name === "Detalle" && col === 12 ? "0" : "#,##0.00",
            };
          return { ...style, value };
        }),
      ),
    ];
    return { sheet: name, data, columns: widths.map((width) => ({ width })) };
  }
  return writeExcelFile([
    sheet(
      "Detalle",
      expense ? "Viáticos y facturas" : "Distribución de horas laboradas",
      expense
        ? "En tasa cero se incluyen únicamente las cuotas del período seleccionado."
        : "",
      report.headers,
      report.rows,
      expense
        ? [30, 14, 28, 24, 24, 20, 60, 45, 20, 12, 18, 18, 10, 14, 24]
        : [30, 14, 14, 14, 16, 24, 14, 30, 60, 30, 14, 14, 14, 14, 14, 16],
    ),
    sheet(
      "Resumen",
      expense
        ? "Resumen de viáticos y facturas"
        : "Resumen de horas por orden de compra",
      report.note,
      report.summaryHeaders,
      [...report.summary, report.totals],
      expense ? [30, 22, 22, 22] : [35, 16, 16, 16, 16, 16, 18],
    ),
  ]).toBlob();
}

export async function download(report: Report, format: "pdf" | "xlsx") {
  const blob =
    format === "pdf"
      ? await (await import("./pdf")).pdf(report)
      : await excel(report);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const name =
    report.kind === "expenses" ? "viaticos_facturas" : "distribucion_horas";
  link.download = name + "_" + Date.now() + "." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
