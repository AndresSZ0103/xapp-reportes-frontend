import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Clock3,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  LogOut,
  ReceiptText,
  Search,
  RotateCcw,
} from "lucide-react";
import "@fontsource-variable/inter";
import anxorLogo from "/anxor.png";
import "./style.css";
import {
  login,
  people,
  records,
  SessionExpired,
  type Filters,
  type Kind,
  type Person,
} from "./api";
import {
  categories,
  createReport,
  display,
  labels,
  type Report,
} from "./report";
import { download } from "./download";

function Brand() {
  return (
    <div className="brand">
      <img src={import.meta.env.BASE_URL + "xapp.svg"} alt="" />
      <div>
        XAPP<small>Anxor Ingeniería</small>
      </div>
    </div>
  );
}

function Login({
  onLogin,
  message,
}: {
  onLogin: (token: string) => void;
  message: string;
}) {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(message);
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLoading(true);
    setError("");
    try {
      onLogin(
        await login(String(data.get("email")), String(data.get("password"))),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar sesión.",
      );
      setLoading(false);
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit} aria-label="Iniciar sesión">
        <img className="login-logo" src={anxorLogo} alt="Anxor Ingeniería" />
        <label htmlFor="email">Correo electrónico</label>
        <div className="input">
          <input
            name="email"
            id="email"
            type="email"
            placeholder="Ingrese su correo electrónico"
            autoComplete="username"
            required
          />
        </div>
        <label htmlFor="password">Contraseña</label>
        <div className="input">
          <input
            name="password"
            id="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Ingrese la contraseña"
            required
          />
          <button
            type="button"
            className="eye"
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <Eye /> : <EyeOff />}
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={loading}>
          {loading ? "Ingresando…" : "Iniciar sesión"}
        </button>
      </form>
    </main>
  );
}

function defaults(kind: Kind): Filters {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Costa_Rica",
  }).format(new Date());
  return {
    kind,
    from: today.slice(0, 8) + "01",
    to: today,
    person: "mine",
    approval: "",
    code: "",
    search: "",
    category: "",
    currency: "",
  };
}

function Preview({ report }: { report: Report }) {
  const [page, setPage] = useState(0);
  const size = 20;
  return (
    <section className="preview">
      <div className="bar">
        <div>
          <h2>{report.title}</h2>
          <p>
            {report.period} · {report.rows.length}{" "}
            {report.rows.length === 1 ? "registro" : "registros"}
          </p>
        </div>
        <div className="exports">
          <button
            onClick={() =>
              download(report, "pdf").catch(() =>
                alert("No se pudo generar el PDF."),
              )
            }
          >
            <FileText /> PDF <Download />
          </button>
          <button
            onClick={() =>
              download(report, "xlsx").catch(() =>
                alert("No se pudo generar el Excel."),
              )
            }
          >
            <FileSpreadsheet /> Excel <Download />
          </button>
        </div>
      </div>
      <dl>
        {report.summaryHeaders.slice(1).map((header, i) => (
          <div key={header}>
            <dt>{header}</dt>
            <dd>{display(report.totals[i + 1])}</dd>
          </div>
        ))}
      </dl>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="Detalle del reporte"
      >
        <table>
          <thead>
            <tr>
              {report.headers.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rows
              .slice(page * size, (page + 1) * size)
              .map((row, index) => (
                <tr key={index}>
                  {row.map((cell, i) => (
                    <td key={i}>{display(cell)}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {report.rows.length > size && (
        <div className="pages">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Anterior
          </button>
          <span>
            {page + 1} de {Math.ceil(report.rows.length / size)}
          </span>
          <button
            disabled={(page + 1) * size >= report.rows.length}
            onClick={() => setPage(page + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </section>
  );
}

function Dashboard({
  token,
  logout,
}: {
  token: string;
  logout: (reason?: string) => void;
}) {
  const [filters, setFilters] = useState(defaults("expenses"));
  const [users, setUsers] = useState<Person[]>([]);
  const [report, setReport] = useState<Report>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [empty, setEmpty] = useState(false);
  const expenses = filters.kind === "expenses";
  useEffect(() => {
    let active = true;
    people(token)
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch((err) => {
        if (active && err instanceof SessionExpired)
          logout("Tu sesión expiró. Vuelve a ingresar.");
      });
    return () => {
      active = false;
    };
  }, [token, logout]);

  function change(next: Filters) {
    setFilters(next);
    setReport(undefined);
    setEmpty(false);
    setError("");
  }
  function field(key: keyof Filters) {
    return {
      id: key,
      value: filters[key],
      onChange: (
        event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
      ) => change({ ...filters, [key]: event.target.value }),
    };
  }
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const scope = ["person", "approval", "category", "currency"]
      .map((name) => {
        const select = form.elements.namedItem(
          name,
        ) as HTMLSelectElement | null;
        return select?.value ? select.selectedOptions[0].text : "";
      })
      .filter(Boolean)
      .join(" · ");
    setError("");
    setReport(undefined);
    setEmpty(false);
    setLoading(true);
    try {
      const source = await records(token, filters);
      const next = createReport(source, filters, scope);
      if (next.rows.length) setReport(next);
      else setEmpty(true);
    } catch (err) {
      if (err instanceof SessionExpired)
        logout("Tu sesión expiró. Vuelve a ingresar.");
      else
        setError(
          err instanceof Error ? err.message : "No se pudo generar el reporte.",
        );
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <header>
        <Brand />
        <button onClick={() => logout()}>
          <LogOut /> Cerrar sesión
        </button>
      </header>
      <main className="dashboard">
        <div className="bar">
          <h1>Reportes</h1>
          <span>Costa Rica</span>
        </div>
        <div className="switch">
          {(["expenses", "worked-hours"] as Kind[]).map((kind) => (
            <button
              key={kind}
              aria-pressed={filters.kind === kind}
              disabled={loading}
              onClick={() => change(defaults(kind))}
            >
              {kind === "expenses" ? <ReceiptText /> : <Clock3 />}
              {labels[kind]}
            </button>
          ))}
        </div>
        <form onSubmit={search}>
          <fieldset disabled={loading}>
            <div>
              <label htmlFor="from">Desde</label>
              <input type="date" {...field("from")} required max={filters.to} />
            </div>
            <div>
              <label htmlFor="to">Hasta</label>
              <input type="date" {...field("to")} required min={filters.from} />
            </div>
            <div>
              <label htmlFor="person">Personal</label>
              <select {...field("person")} name="person">
                <option value="mine">Mis registros</option>
                {users.length > 0 && (
                  <option value="all">Todo el equipo</option>
                )}
                {users.map((user) => (
                  <option value={user.user_id} key={user.user_id}>
                    {user.user_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="approval">Aprobación</label>
              <select {...field("approval")} name="approval">
                <option value="">Todos los estados</option>
                <option value={expenses ? "approved" : "true"}>
                  Aprobados
                </option>
                <option value={expenses ? "pending" : "false"}>
                  {expenses ? "En solicitud" : "Sin aprobar"}
                </option>
                {expenses && <option value="rejected">Rechazados</option>}
              </select>
            </div>
            <div>
              <label htmlFor="code">Rubro</label>
              <input {...field("code")} placeholder="Código del rubro" />
            </div>
            {expenses && (
              <>
                <div>
                  <label htmlFor="category">Categoría</label>
                  <select {...field("category")} name="category">
                    <option value="">Todas</option>
                    {Object.entries(categories).map(([key, name]) => (
                      <option key={key} value={key}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="currency">Moneda</label>
                  <select {...field("currency")} name="currency">
                    <option value="">Todas</option>
                    <option value="CRC">Colones (CRC)</option>
                    <option value="USD">Dólares (USD)</option>
                  </select>
                </div>
              </>
            )}
            <div>
              <label htmlFor="search">Búsqueda</label>
              <input
                type="search"
                {...field("search")}
                placeholder="Texto a buscar"
              />
            </div>
          </fieldset>
          <div className="actions">
            <button
              type="button"
              disabled={loading}
              onClick={() => change(defaults(filters.kind))}
            >
              <RotateCcw />
              Restablecer
            </button>
            <button className="primary" disabled={loading}>
              <Search />
              {loading ? "Consultando…" : "Consultar"}
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {empty && (
            <p role="status">
              No hay registros para los filtros seleccionados.
            </p>
          )}
        </form>
        {report && <Preview report={report} />}
      </main>
    </>
  );
}

function App() {
  const [session, setSession] = useState({ token: "", message: "" });
  const logout = useCallback(
    (message = "") => setSession({ token: "", message }),
    [],
  );
  return session.token ? (
    <Dashboard token={session.token} logout={logout} />
  ) : (
    <Login
      message={session.message}
      onLogin={(token) => setSession({ token, message: "" })}
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
