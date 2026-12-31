import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "./session";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { DateRangeField } from "./date-range";
import { RubroField } from "./rubro-field";
import { PersonField, personLabel } from "./person-field";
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
  onLogin: (token: string, remember: boolean) => Promise<void>;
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
      const token = await login(
        String(data.get("email")),
        String(data.get("password")),
      );
      await onLogin(token, data.has("remember"));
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
        <Label htmlFor="email">Correo electrónico</Label>
        <div className="input">
          <Input
            name="email"
            id="email"
            type="email"
            placeholder="Ingrese su correo electrónico"
            autoComplete="username"
            required
          />
        </div>
        <Label htmlFor="password">Contraseña</Label>
        <div className="input">
          <Input
            name="password"
            id="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Ingrese la contraseña"
            required
          />
          <Button
            variant="ghost"
            type="button"
            className="eye"
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <Eye /> : <EyeOff />}
          </Button>
        </div>
        <div className="remember">
          <Checkbox id="remember" name="remember" disabled={loading} />
          <Label htmlFor="remember">Recordar sesión en este dispositivo</Label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <Button className="primary" type="submit" disabled={loading}>
          {loading ? "Ingresando…" : "Iniciar sesión"}
        </Button>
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
          <Button
            variant="outline"
            onClick={() =>
              download(report, "pdf").catch(() =>
                alert("No se pudo generar el PDF."),
              )
            }
          >
            <FileText /> PDF <Download />
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              download(report, "xlsx").catch(() =>
                alert("No se pudo generar el Excel."),
              )
            }
          >
            <FileSpreadsheet /> Excel <Download />
          </Button>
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
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              {report.headers.map((h) => (
                <TableHead scope="col" key={h}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.rows
              .slice(page * size, (page + 1) * size)
              .map((row, index) => (
                <TableRow key={index}>
                  {row.map((cell, i) => (
                    <TableCell key={i}>{display(cell)}</TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
      {report.rows.length > size && (
        <div className="pages">
          <Button
            variant="outline"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </Button>
          <span>
            {page + 1} de {Math.ceil(report.rows.length / size)}
          </span>
          <Button
            variant="outline"
            disabled={(page + 1) * size >= report.rows.length}
            onClick={() => setPage(page + 1)}
          >
            Siguiente
          </Button>
        </div>
      )}
    </section>
  );
}

type FilterChoice = {
  key: "approval" | "category" | "currency";
  label: string;
  options: [string, string][];
};

function choices(expenses: boolean): FilterChoice[] {
  const approval: FilterChoice = {
    key: "approval",
    label: "Aprobación",
    options: [
      ["", "Todos los estados"],
      [expenses ? "approved" : "true", "Aprobados"],
      [
        expenses ? "pending" : "false",
        expenses ? "En solicitud" : "Sin aprobar",
      ],
    ],
  };
  if (!expenses) return [approval];
  approval.options.push(["rejected", "Rechazados"]);
  return [
    approval,
    {
      key: "category",
      label: "Categoría",
      options: [["", "Todas"], ...Object.entries(categories)],
    },
    {
      key: "currency",
      label: "Moneda",
      options: [
        ["", "Todas"],
        ["CRC", "Colones (CRC)"],
        ["USD", "Dólares (USD)"],
      ],
    },
  ];
}

function Dashboard({
  token,
  logout,
  signOut,
}: {
  token: string;
  logout: (reason?: string) => void;
  signOut: () => void;
}) {
  const [filters, setFilters] = useState(defaults("expenses"));
  const [users, setUsers] = useState<Person[]>([]);
  const [report, setReport] = useState<Report>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [empty, setEmpty] = useState(false);
  const expenses = filters.kind === "expenses";
  const options = choices(expenses);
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
  function selectField({ key, label, options }: FilterChoice) {
    return (
      <div key={key}>
        <Label htmlFor={key}>{label}</Label>
        <Select
          value={filters[key] || "all-options"}
          disabled={loading}
          onValueChange={(value) =>
            change({ ...filters, [key]: value === "all-options" ? "" : value })
          }
        >
          <SelectTrigger
            id={key}
            className="w-full min-w-0 px-3 text-[15px] data-[size=default]:h-[46px]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            position="popper"
            align="start"
            className="max-w-[calc(100vw-24px)]"
          >
            {options.map(([value, name]) => (
              <SelectItem key={value} value={value || "all-options"}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const scope = [
      personLabel(filters.person),
      ...options.map(({ key, options }) =>
        filters[key]
          ? options.find(([value]) => value === filters[key])?.[1]
          : "",
      ),
    ]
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
        <Button variant="ghost" onClick={signOut}>
          <LogOut /> Cerrar sesión
        </Button>
      </header>
      <main className="dashboard">
        <div className="bar">
          <h1>Reportes</h1>
          <span>Costa Rica</span>
        </div>
        <div className="switch">
          {(["expenses", "worked-hours"] as Kind[]).map((kind) => (
            <Button
              variant="outline"
              key={kind}
              aria-pressed={filters.kind === kind}
              disabled={loading}
              onClick={() => change(defaults(kind))}
            >
              {kind === "expenses" ? <ReceiptText /> : <Clock3 />}
              {labels[kind]}
            </Button>
          ))}
        </div>
        <form onSubmit={search}>
          <fieldset disabled={loading}>
            <DateRangeField
              from={filters.from}
              to={filters.to}
              disabled={loading}
              onChange={(from, to) => change({ ...filters, from, to })}
            />
            <PersonField
              users={users}
              value={filters.person}
              disabled={loading}
              onChange={(person) => change({ ...filters, person })}
            />
            {selectField(options[0])}
            <RubroField
              token={token}
              value={filters.code}
              disabled={loading}
              onChange={(code) => change({ ...filters, code })}
              onExpired={() => logout("Tu sesión expiró. Vuelve a ingresar.")}
            />
            {options.slice(1).map(selectField)}
            <div>
              <Label htmlFor="search">Búsqueda</Label>
              <Input
                type="search"
                id="search"
                value={filters.search}
                onChange={(event) =>
                  change({ ...filters, search: event.target.value })
                }
                placeholder="Texto a buscar"
              />
            </div>
          </fieldset>
          <div className="actions">
            <Button
              variant="ghost"
              type="button"
              disabled={loading}
              onClick={() => change(defaults(filters.kind))}
            >
              <RotateCcw />
              Restablecer
            </Button>
            <Button className="primary" disabled={loading}>
              <Search />
              {loading ? "Consultando…" : "Consultar"}
            </Button>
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
  const { session, signIn, signOut, logout, retry } = useSession();
  if (session.status === "active") {
    return (
      <Dashboard token={session.token} logout={logout} signOut={signOut} />
    );
  }
  if (session.status === "login") {
    return <Login message={session.message} onLogin={signIn} />;
  }
  return (
    <main className="login">
      <div className="text-center" role="status">
        {session.status === "closing" ? (
          "Cerrando sesión…"
        ) : session.status === "checking" ? (
          "Comprobando sesión…"
        ) : (
          <>
            <p>No se pudo comprobar tu sesión. Revisa tu conexión.</p>
            <Button onClick={retry} className="mt-4">
              Reintentar
            </Button>
            <Button variant="ghost" onClick={signOut} className="mt-4">
              Cerrar sesión
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
