const api = "https://intranet.anxor.com/api";
const regional = api + "/anxiders/costa-rica/";

export type Kind = "expenses" | "worked-hours";
export type Filters = {
  kind: Kind;
  from: string;
  to: string;
  person: "mine" | "all" | Person[];
  approval: string;
  code: string;
  search: string;
  category: string;
  currency: string;
};
export type Person = { user_id: number; user_name: string };
export type Source = {
  id: number;
  user_name: string;
  approval_status: string;
  meal_type?: string;
  source_created_at?: string;
  created_at?: string;
  can_submit_approval?: boolean;
  approval?: { state: string };
  expense_date: string;
  category: string;
  expense_type: string;
  description?: string;
  purchase_order: string;
  payment_method?: string;
  included_people?: string[];
  months_count?: number;
  amount_crc: string;
  amount_usd: string;
  currency: string;
  work_date: string;
  start_time: string;
  end_time: string;
  shift_time: string;
  work_code?: string;
  work_classification?: string;
  ordinary_time_counter: string;
  extra_hours_counter: string;
  double_hours_counter: string;
  triple_hours_counter?: string;
  accumulated_hours?: string;
  approved: boolean;
};

export class SessionExpired extends Error {}

async function request(url: string, options: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error("No se pudo conectar con XAPP. Inténtalo de nuevo.");
  }
  if (response.status === 401 && options.method !== "POST")
    throw new SessionExpired();
  if (response.status === 403)
    throw new Error("Tu cuenta no tiene permiso para esta consulta.");
  if (!response.ok)
    throw new Error(
      options.method === "POST" && response.status < 500
        ? "Revisa tu correo y contraseña de XAPP."
        : "XAPP no pudo completar la consulta. Inténtalo de nuevo.",
    );
  return response.json();
}

export async function sessionDeadline(token: string) {
  const result = await request(api + "/service-company/auth/session", {
    headers: { Authorization: "Bearer " + token },
  });
  const seconds = result?.expires_at;
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) {
    throw new Error("No se pudo comprobar la vigencia de la sesión.");
  }
  const deadline = seconds * 1000;
  if (deadline <= Date.now()) throw new SessionExpired();
  return deadline;
}

export async function revokeSession(token: string) {
  await request(api + "/service-company/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });
}

export async function login(email: string, password: string) {
  const result = await request(api + "/service-company/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  for (const source of [result, result.data]) {
    const token =
      source?.token ??
      source?.access_token ??
      source?.accessToken ??
      source?.jwt;
    if (typeof token === "string" && token.trim()) return token.trim();
  }
  throw new Error("XAPP no devolvió una sesión válida.");
}

async function pages<T extends Person | Source>(
  path: string,
  token: string,
  params: URLSearchParams,
  key: "id" | "user_id",
): Promise<T[]> {
  const result: T[] = [];
  const ids = new Set<number>();
  let total: number | undefined;
  params.set("limit", "50");
  do {
    params.set("skip", String(result.length));
    const page = await request(regional + path + "?" + params, {
      headers: { Authorization: "Bearer " + token },
    });
    total ??= page.total;
    if (
      !Number.isSafeInteger(total) ||
      total! < 0 ||
      page.total !== total ||
      !Array.isArray(page.items) ||
      result.length + page.items.length > total! ||
      (!page.items.length && result.length < total!)
    ) {
      throw new Error(
        "El listado cambió durante la consulta. Vuelve a consultar.",
      );
    }
    for (const item of page.items) {
      if (
        !Number.isSafeInteger(item?.[key]) ||
        ids.has(item[key]) ||
        !item.user_name?.trim()
      ) {
        throw new Error(
          "XAPP devolvió registros repetidos o incompletos. Vuelve a consultar.",
        );
      }
      ids.add(item[key]);
      result.push(item);
    }
  } while (result.length < total!);
  return result;
}

export async function rubros(token: string): Promise<string[]> {
  const response = await request(api + "/odoo/oc/costa-rica", {
    headers: { Authorization: "Bearer " + token },
  });
  const sales = response?.ventas ?? response?.items;
  if (!Array.isArray(sales)) throw new Error("Catálogo de rubros inválido.");
  const names = new Set<string>();
  for (const sale of sales) {
    if (typeof sale?.rubro !== "string") continue;
    const name = sale.rubro.trim();
    if (name) names.add(name);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b, "es-CR"));
}

export function people(token: string) {
  return pages<Person>(
    "weekly-availability/participants",
    token,
    new URLSearchParams(),
    "user_id",
  );
}

export async function records(token: string, filters: Filters) {
  const { kind, person, from, to, code, search, category, currency, approval } =
    filters;
  const params = new URLSearchParams({
    only_mine: String(person === "mine"),
    status: "true",
    date_to: to,
  });
  if (search.trim()) params.set("search", search.trim());
  if (kind === "expenses") {
    // Older purchases may have installments due in the selected period.
    if (code.trim()) params.set("purchase_order", code.trim());
    if (currency) params.set("currency", currency);
    if (category) params.set("category", category);
    if (approval) params.set("approval_status", approval);
  } else {
    params.set("date_from", from);
    if (code.trim()) params.set("work_code", code.trim());
    if (approval) params.set("approved", approval);
  }
  if (!Array.isArray(person))
    return pages<Source>(kind + "/", token, params, "id");

  const result: Source[] = [];
  const ids = new Set<number>();
  for (const { user_id } of person) {
    params.set("user_id", String(user_id));
    const items = await pages<Source>(kind + "/", token, params, "id");
    for (const item of items) {
      if (ids.has(item.id)) {
        throw new Error(
          "Hay registros repetidos entre las personas seleccionadas. Vuelve a consultar.",
        );
      }
      ids.add(item.id);
      result.push(item);
    }
  }
  return result;
}
