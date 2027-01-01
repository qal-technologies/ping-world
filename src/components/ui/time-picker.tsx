"use client";

import * as React from "react";
import { Clock3 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ControlAppearanceProps } from "./control-appearance";

export interface TimePickerProps extends ControlAppearanceProps {
  /** Local 24-hour time in HH:mm format. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  minuteStep?: 1 | 5 | 10 | 15 | 30;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  showDoneButton?: boolean;
  showFieldLabels?: boolean;
}

function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

function padTime(value: number): string {
  return String(value).padStart(2, "0");
}

/** Custom 24-hour time picker built from Ping World popover and select controls. */
export function TimePicker({
  value,
  defaultValue = "12:00",
  onValueChange,
  minuteStep = 5,
  disabled = false,
  placeholder = "Choose a time",
  className,
  id,
  showIcon = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = true,
  showDoneButton = true,
  showFieldLabels = true,
}: TimePickerProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const selectedValue = value ?? internalValue;
  const selected = parseTime(selectedValue) ?? { hour: 12, minute: 0 };
  const [open, setOpen] = React.useState(false);
  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, index) => index * minuteStep)
    .filter((minute) => minute < 60);

  const updateTime = (hour: number, minute: number) => {
    const nextValue = `${padTime(hour)}:${padTime(minute)}`;
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={selectedValue ? `Selected time: ${selectedValue}` : placeholder}
            aria-expanded={open}
            className={cn(fullWidth && "w-full", "justify-start gap-2 font-mono font-normal", compact && "h-7", !showBorder && "border-transparent", !showBackground && "bg-transparent hover:bg-transparent", className)}
          />
        }
      >
        {showIcon && <Clock3 className="size-4 shrink-0 text-primary" />}
        <span>{parseTime(selectedValue) ? selectedValue : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 space-y-3 p-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="min-w-0 space-y-1.5 text-xs text-muted-foreground">
            {showFieldLabels && <span className="font-medium">Hour</span>}
            <Select
              value={padTime(selected.hour)}
              onValueChange={(next) => {
                if (next !== null) updateTime(Number(next), selected.minute);
              }}
            >
              <SelectTrigger aria-label="Hour" className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 24 }, (_, hour) => (
                  <SelectItem key={hour} value={padTime(hour)}>{padTime(hour)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="min-w-0 space-y-1.5 text-xs text-muted-foreground">
            {showFieldLabels && <span className="font-medium">Minute</span>}
            <Select
              value={padTime(selected.minute)}
              onValueChange={(next) => {
                if (next !== null) updateTime(selected.hour, Number(next));
              }}
            >
              <SelectTrigger aria-label="Minute" className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {minutes.map((minute) => (
                  <SelectItem key={minute} value={padTime(minute)}>{padTime(minute)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
        {showDoneButton && <div className="flex items-center justify-between border-t border-border pt-2">
          <span className="font-mono text-sm font-semibold text-foreground">{selectedValue || "12:00"}</span>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button>
        </div>}
      </PopoverContent>
    </Popover>
  );
}
