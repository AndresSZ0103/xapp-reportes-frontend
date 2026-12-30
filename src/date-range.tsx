import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays } from "lucide-react";
import { type DateRange } from "react-day-picker";
import { es } from "react-day-picker/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { dateLabel } from "./report";

type Props = {
  from: string;
  to: string;
  disabled: boolean;
  onChange: (from: string, to: string) => void;
};

export function DateRangeField({ from, to, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<DateRange>();
  const range = dateLabel(from) + " – " + dateLabel(to);

  function toggle(next: boolean) {
    if (next) setSelection({ from: parseISO(from), to: parseISO(to) });
    setOpen(next);
  }

  function apply() {
    if (!selection?.from || !selection.to) return;
    onChange(
      format(selection.from, "yyyy-MM-dd"),
      format(selection.to, "yyyy-MM-dd"),
    );
    setOpen(false);
  }

  return (
    <div className="col-span-2">
      <Label htmlFor="period">Período</Label>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <Button
            id="period"
            type="button"
            variant="outline"
            disabled={disabled}
            className="h-[46px] w-full justify-start gap-3 px-3 text-[15px] font-normal"
            aria-label={"Período, " + range}
          >
            <CalendarDays className="size-5 text-muted-foreground" />
            {range}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={8}
          collisionPadding={8}
          className="w-auto max-w-[calc(100vw-16px)] max-h-[var(--radix-popover-content-available-height)] gap-1 overflow-hidden p-2"
          aria-label="Seleccionar período"
        >
          <Calendar
            mode="range"
            locale={es}
            captionLayout="dropdown"
            autoFocus
            defaultMonth={parseISO(from)}
            selected={selection}
            onSelect={setSelection}
            resetOnSelect
            required
            showOutsideDays={false}
            className="min-h-0 overflow-y-auto [--cell-size:clamp(34px,10vw,40px)] [@media(max-height:770px)]:[--cell-size:34px] [&_.rdp-caption_label]:capitalize [&_.rdp-week]:mt-1 [&_.rdp-month]:gap-2"
          />
          <div className="flex shrink-0 items-center justify-between gap-2 border-t px-2 pt-2">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="button" disabled={!selection?.to} onClick={apply}>
              Aplicar
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
