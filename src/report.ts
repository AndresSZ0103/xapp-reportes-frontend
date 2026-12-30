import type { Filters, Source } from "./api";

export const categories: Record<string, string> = {
  meal: "Alimentación",
  travel: "Transporte y hospedaje",
  work_expense: "Gastos de trabajo",
};
export const labels = {
  expenses: "Viáticos y facturas",
  "worked-hours": "Horas laboradas",
};
export const dateLabel = (value: string) =>
  value.slice(0, 10).split("-").reverse().join("/");
export const display = (value: string | number) =>
  typeof value === "number"
    ? value.toLocaleString("es-CR", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      })
    : value;

type Row = (number | string)[];
export type Report = {
  kind: Filters["kind"];
  title: string;
  period: string;
  scope: string;
  headers: string[];
  rows: Row[];
  totals: Row;
  summaryHeaders: string[];
  summary: Row[];
  note: string;
};

export function reportRange(report: Report) {
  const [from, to] = report.period.split(" – ");
  const date = (s: string) =>
    report.kind === "expenses" ? s.replaceAll("/", "-") : s;
  const filters =
    report.scope === "Mis registros"
      ? report.period
      : report.period + " · " + report.scope;
  return { range: "Del " + date(from) + " al " + date(to), filters };
}

function cents(value: string) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match)
    throw new Error("Hay un importe inválido en los registros de XAPP.");
  const fraction = (match[2] ?? "").padEnd(3, "0");
  const result =
    Number(match[1] + fraction.slice(0, 2)) + (fraction[2] >= "5" ? 1 : 0);
  if (!Number.isSafeInteger(result))
    throw new Error("El importe excede el límite del reporte.");
  return result;
}

function installmentDate(purchase: string, offset: number) {
  const [year, month, day] = purchase.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
  return new Date(Date.UTC(year, month + offset - 1, Math.min(day, last)))
    .toISOString()
    .slice(0, 10);
}

const text = (value?: string) => value?.trim() || "-";
const sections = ["Viáticos", "Uso de equipos", "Gastos de trabajo"];
const sectionOrder = (name: string) =>
  sections.includes(name) ? sections.indexOf(name) : sections.length;
function section(item: Source) {
  if (["Alimentación", "Hospedaje"].includes(item.expense_type))
    return sections[0];
  if (item.expense_type === "Transporte") return sections[1];
  if (item.category === "viaticos") return sections[0];
  if (item.category === "equipment") return sections[1];
  return categories[item.category] ?? item.category;
}

function status(item: Source, expense: boolean) {
  if (item.approval) {
    const names: Record<string, string> = {
      pending: expense ? "Pendiente de aprobación" : "Pendiente",
      waiting: "En espera",
      needs_review: "Requiere revisión",
      approved: "Aprobada",
      rejected: "Rechazada",
      cancelled: "Cancelada",
    };
    return names[item.approval.state] ?? "En revisión";
  }
  if (expense) {
    if (item.approval_status === "approved") return "Aprobado";
    if (item.approval_status === "rejected") return "Rechazado";
    return "Sin enviar a aprobación";
  }
  if (item.approved) return "Aprobada";
  return item.can_submit_approval ? "Por enviar" : "En solicitud";
}

function expenses(source: Source[], { from, to }: Filters) {
  const details: {
    date: string;
    row: Row;
    crc: number;
    usd: number;
    id: number;
  }[] = [];
  const sums = new Map<string, number[]>();
  for (const item of source) {
    const purchase = item.expense_date.slice(0, 10);
    const financed = item.payment_method?.trim().toLowerCase() === "tasa cero";
    const months = financed ? item.months_count! : 1;
    if (!Number.isSafeInteger(months) || months < 1)
      throw new Error(
        "Un gasto a tasa cero tiene una cantidad de cuotas inválida.",
      );
    const amounts = [cents(item.amount_crc), cents(item.amount_usd)];
    const category = section(item);
    const monthIndex = (value: string) =>
      Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
    const first = Math.max(0, monthIndex(from) - monthIndex(purchase));
    const last = Math.min(months - 1, monthIndex(to) - monthIndex(purchase));
    for (let i = first; i <= last; i++) {
      const date = installmentDate(purchase, i);
      if (date < from || date > to) continue;
      const [crc, usd] = amounts.map(
        (amount) =>
          Math.floor(amount / months) +
          (i === months - 1 ? amount % months : 0),
      );
      const group = sums.get(category) ?? [0, 0];
      group[0] += crc;
      group[1] += usd;
      sums.set(category, group);
      details.push({
        date,
        id: item.id,
        crc,
        usd,
        row: [
          item.user_name,
          dateLabel(date),
          item.purchase_order,
          category,
          item.expense_type,
          text(item.meal_type),
          text(item.description),
          item.included_people?.join(", ") ?? "",
          text(item.payment_method),
          item.currency,
          crc / 100,
          usd / 100,
          financed ? months : "",
          financed ? i + 1 + "/" + months : "",
          status(item, true),
        ],
      });
    }
  }
  details.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      String(a.row[0]).localeCompare(String(b.row[0])) ||
      a.id - b.id,
  );
  const summaryRow = (name: string, crc: number, usd: number) => [
    name,
    crc / 100,
    Math.round((crc * 100) / 113) / 100,
    usd / 100,
  ];
  return {
    headers: [
      "Usuario",
      "Fecha",
      "OC Servicio",
      "Sección",
      "Tipo de gasto",
      "Tipo alimentación",
      "Justificación",
      "Participantes",
      "Método de pago",
      "Moneda",
      "Colones",
      "Dólares",
      "Meses",
      "Cuota",
      "Estado",
    ],
    rows: details.map((d) => d.row),
    summaryHeaders: [
      "Sección",
      "Colones con IVA",
      "Colones sin IVA",
      "Dólares",
    ],
    summary: Array.from(sums, ([name, [crc, usd]]) =>
      summaryRow(name, crc, usd),
    ).sort((a, b) => sectionOrder(String(a[0])) - sectionOrder(String(b[0]))),
    totals: summaryRow(
      "TOTAL GENERAL",
      details.reduce((a, d) => a + d.crc, 0),
      details.reduce((a, d) => a + d.usd, 0),
    ),
    note: "Colones sin IVA = importe dividido entre 1,13. Dólares sin conversión. La última cuota absorbe el ajuste de centavos.",
  };
}

function hours(source: Source[]) {
  const counter = (value?: string) => {
    const number = Number(String(value ?? "0").replace(",", "."));
    if (!Number.isFinite(number) || number < 0)
      throw new Error("Hay un contador de horas inválido.");
    return number;
  };
  const groups = new Map<string, number[]>();
  const totals = [0, 0, 0, 0, 0, 0];
  const rows = source
    .slice()
    .sort(
      (a, b) =>
        a.work_date.localeCompare(b.work_date) ||
        a.user_name.localeCompare(b.user_name) ||
        a.start_time.localeCompare(b.start_time) ||
        a.id - b.id,
    )
    .map((item) => {
      const ordinary = counter(item.ordinary_time_counter);
      const extra = counter(item.extra_hours_counter);
      let double = counter(item.double_hours_counter);
      let triple = counter(item.triple_hours_counter);
      if (
        new Date(item.work_date.slice(0, 10)).getUTCDay() === 0 &&
        !triple &&
        double > 8
      ) {
        triple = double - 8;
        double = 8;
      }
      const values = [
        ordinary,
        extra,
        double,
        triple,
        counter(item.accumulated_hours),
        ordinary + extra + double + triple,
      ];
      const code = text(item.work_code);
      const group = groups.get(code) ?? [0, 0, 0, 0, 0, 0];
      values.forEach((value, i) => {
        group[i] += value;
        totals[i] += value;
      });
      groups.set(code, group);
      const time = (value: string) =>
        value.includes("T") ? value.slice(11, 16) : value.slice(0, 5);
      const created = item.source_created_at || item.created_at;
      return [
        item.user_name,
        dateLabel(item.work_date),
        time(item.start_time),
        time(item.end_time),
        item.shift_time,
        status(item, false),
        created ? dateLabel(created) : "-",
        code,
        text(item.description),
        text(item.work_classification),
        ...values,
      ];
    });
  const columns = [
    "Ordinarias",
    "Extras",
    "Dobles",
    "Triples",
    "Acumuladas",
    "Total horas",
  ];
  return {
    headers: [
      "Usuario",
      "Fecha",
      "Hora inicio",
      "Hora fin",
      "Jornada",
      "Estado",
      "Fecha creación",
      "Orden de compra",
      "Tarea",
      "Clasificación",
      ...columns,
    ],
    rows,
    summaryHeaders: ["Orden de compra", ...columns],
    summary: Array.from(groups, ([name, values]) => [name, ...values]).sort(
      (a, b) => String(a[0]).localeCompare(String(b[0])),
    ),
    totals: ["TOTAL GENERAL", ...totals],
    note: "Las horas acumuladas están incluidas en las ordinarias; no se suman nuevamente al total.",
  };
}

export function createReport(
  source: Source[],
  filters: Filters,
  scope: string,
): Report {
  const data =
    filters.kind === "expenses" ? expenses(source, filters) : hours(source);
  const details = [
    scope,
    filters.code.trim() && "Rubro: " + filters.code.trim(),
    filters.search.trim() && "Búsqueda: " + filters.search.trim(),
  ];
  return {
    ...data,
    kind: filters.kind,
    title: labels[filters.kind],
    period: dateLabel(filters.from) + " – " + dateLabel(filters.to),
    scope: details.filter(Boolean).join(" · "),
  };
}
