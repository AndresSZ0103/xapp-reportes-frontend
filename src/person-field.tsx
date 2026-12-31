import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { Filters, Person } from "./api";

type Selection = Filters["person"];

export function personLabel(value: Selection) {
  if (value === "mine") return "Mis registros";
  if (value === "all") return "Todo el equipo";
  return value.map((person) => person.user_name).join(", ");
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

type Props = {
  users: Person[];
  value: Selection;
  disabled: boolean;
  onChange: (value: Selection) => void;
};

export function PersonField({ users, value, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = Array.isArray(value) ? value : [];
  const ids = new Set(selected.map((person) => person.user_id));
  const terms = normalize(query.trim()).split(/\s+/);
  const visible = users.filter((person) => {
    const name = normalize(person.user_name);
    return terms.every((term) => name.includes(term));
  });
  const summary =
    selected.length > 1 ? selected.length + " personas" : personLabel(value);

  function select(person: Person, checked: boolean) {
    const next = checked
      ? [...selected, person]
      : selected.filter((p) => p.user_id !== person.user_id);
    onChange(next.length ? next : "mine");
  }

  function toggle(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }

  return (
    <div className="min-w-0">
      <Label htmlFor="person">Personal</Label>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <Button
            id="person"
            type="button"
            variant="outline"
            disabled={disabled}
            className="h-[46px] w-full justify-between px-3 text-[15px] font-normal"
            title={personLabel(value)}
          >
            <span className="truncate">{summary}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Seleccionar personal"
          className="w-[min(350px,calc(100vw-24px))] max-h-[var(--radix-popover-content-available-height)] gap-2 overflow-hidden"
        >
          <div className="relative">
            <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar personal"
              placeholder="Buscar por nombre"
              className="h-10 pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="min-h-0 max-h-72 overflow-y-auto overscroll-contain">
            {!query.trim() && (
              <div className="mb-1 flex flex-wrap gap-1 border-b pb-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"
                  aria-pressed={value === "mine"}
                  onClick={() => onChange("mine")}
                >
                  Mis registros
                </Button>
                {users.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary aria-pressed:hover:text-primary-foreground"
                    aria-pressed={value === "all"}
                    onClick={() => onChange("all")}
                  >
                    Todo el equipo
                  </Button>
                )}
              </div>
            )}
            {visible.map((person) => (
              <div
                key={person.user_id}
                className="flex items-center gap-3 rounded-md px-3 hover:bg-accent"
              >
                <Checkbox
                  id={"person-" + person.user_id}
                  checked={ids.has(person.user_id)}
                  onCheckedChange={(checked) =>
                    select(person, checked === true)
                  }
                />
                <Label
                  htmlFor={"person-" + person.user_id}
                  className="!mb-0 min-w-0 flex-1 cursor-pointer py-2.5 !font-normal leading-5 wrap-anywhere"
                >
                  {person.user_name}
                </Label>
              </div>
            ))}
            {!visible.length && (
              <p role="status" className="px-2 py-3">
                {users.length
                  ? "Sin coincidencias."
                  : "No hay personal disponible."}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t pt-2">
            <span className="truncate text-muted-foreground" aria-live="polite">
              {summary}
            </span>
            <Button type="button" onClick={() => toggle(false)}>
              Listo
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
