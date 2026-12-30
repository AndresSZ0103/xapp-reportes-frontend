import { useState } from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Label } from "@/components/ui/label";
import { rubros, SessionExpired } from "./api";

type Props = {
  token: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onExpired: () => void;
};

export function RubroField({
  token,
  value,
  disabled,
  onChange,
  onExpired,
}: Props) {
  const [catalog, setCatalog] = useState<string[]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function loadCatalog(open: boolean) {
    if (!open || catalog || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      setCatalog(await rubros(token));
    } catch (error) {
      if (error instanceof SessionExpired) onExpired();
      else setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-w-0">
      <Label htmlFor="code">Rubro</Label>
      <Combobox
        items={catalog ?? []}
        disabled={disabled}
        value={value || null}
        inputValue={value}
        onOpenChange={loadCatalog}
        onInputValueChange={(text, event) => {
          if (event.reason === "input-change") onChange(text);
        }}
        onValueChange={(name, event) => {
          if (event.reason === "item-press" || event.reason === "clear-press") {
            onChange(name ?? "");
          }
        }}
      >
        <ComboboxInput
          id="code"
          placeholder="Escribe o selecciona"
          autoComplete="off"
          disabled={disabled}
          className="h-[46px] w-full [&_input]:text-[15px] [&_input]:max-sm:text-base"
          showClear={Boolean(value)}
        />
        <ComboboxContent className="w-[min(420px,calc(100vw-48px))] min-w-0">
          <ComboboxEmpty className="px-3 py-3" role="status">
            {loading
              ? "Cargando rubros de Odoo…"
              : failed
                ? "No se pudo consultar Odoo. Puedes escribir el rubro."
                : "Sin coincidencias. Puedes usar el rubro escrito."}
          </ComboboxEmpty>
          <ComboboxList>
            {(name: string) => (
              <ComboboxItem
                key={name}
                value={name}
                className="min-h-10 px-3 py-2 wrap-anywhere"
              >
                {name}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
