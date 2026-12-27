"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ControlAppearanceProps } from "./control-appearance";

const DEFAULT_SWATCHES = [
  "#985CFF", "#2255FD", "#22D4FD", "#22C985",
  "#F59E0B", "#F97316", "#EF4444", "#EC4899",
  "#F8FAFC", "#CBD5E1", "#64748B", "#0F172A",
] as const;

export interface ColorPickerProps extends ControlAppearanceProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  swatches?: readonly string[];
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  showSwatches?: boolean;
  showHexInput?: boolean;
  showPreview?: boolean;
  showChevron?: boolean;
}

function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[\da-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[\da-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed.slice(1).split("").map((part) => part + part).join("")}`.toUpperCase();
  }
  return null;
}

/** Compact themed palette with a validated hex input and no OS colour dialog. */
export function ColorPicker({
  value,
  defaultValue = "#985CFF",
  onValueChange,
  swatches = DEFAULT_SWATCHES,
  disabled = false,
  className,
  ariaLabel = "Choose a colour",
  showSwatches = true,
  showHexInput = true,
  showPreview = true,
  showChevron = true,
  showIcon = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = false,
}: ColorPickerProps) {
  const [internalValue, setInternalValue] = React.useState(normalizeHex(defaultValue) ?? "#985CFF");
  const selected = normalizeHex(value ?? internalValue) ?? "#985CFF";
  const [draft, setDraft] = React.useState(selected);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => setDraft(selected), [selected]);

  const choose = (nextValue: string) => {
    const normalized = normalizeHex(nextValue);
    if (!normalized) return;
    if (value === undefined) setInternalValue(normalized);
    setDraft(normalized);
    onValueChange?.(normalized);
  };

  const applyDraft = () => {
    const normalized = normalizeHex(draft);
    if (normalized) choose(normalized);
    else setDraft(selected);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-expanded={open}
            className={cn(
              "inline-flex min-w-0 items-center gap-2 rounded-lg text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
              compact ? "h-7 px-2" : "h-9 px-2.5",
              fullWidth && "w-full",
              showBorder && "border border-input",
              showBackground && "bg-background",
              className,
            )}
          />
        }
      >
        {showPreview && <span className="size-4 shrink-0 rounded border border-black/15 shadow-inner" style={{ backgroundColor: selected }} />}
        <span className="flex-1 text-left font-mono text-xs">{selected}</span>
        {showChevron && showIcon && <ChevronDown className="size-3.5 text-muted-foreground" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 space-y-3 p-3">
        {showSwatches && <div className="grid grid-cols-6 gap-2">
          {swatches.map((swatch) => {
            const normalized = normalizeHex(swatch);
            if (!normalized) return null;
            const active = normalized === selected;
            return (
              <button
                key={normalized}
                type="button"
                aria-label={normalized}
                aria-pressed={active}
                title={normalized}
                onClick={() => choose(normalized)}
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg border border-black/10 shadow-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active && "ring-2 ring-primary ring-offset-2 ring-offset-popover",
                )}
                style={{ backgroundColor: normalized }}
              >
                {active && <Check className={cn("size-4", ["#F8FAFC", "#CBD5E1"].includes(normalized) ? "text-slate-900" : "text-white")} />}
              </button>
            );
          })}
        </div>}
        {showHexInput && <div className="flex items-center gap-2 border-t border-border pt-3">
          {showPreview && <span className="size-8 shrink-0 rounded-md border border-border" style={{ backgroundColor: selected }} />}
          <Input
            aria-label="Hex colour value"
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onBlur={applyDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                applyDraft();
                setOpen(false);
              }
              if (event.key === "Escape") setDraft(selected);
            }}
            maxLength={7}
            spellCheck={false}
            className="h-8 font-mono text-xs uppercase"
          />
        </div>}
      </PopoverContent>
    </Popover>
  );
}
