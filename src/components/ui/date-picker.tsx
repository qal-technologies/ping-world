"use client";

import * as React from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ControlAppearanceProps } from "./control-appearance";

export interface DatePickerProps extends ControlAppearanceProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  clearable?: boolean;
  placeholder?: string;
  locale?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  className?: string;
  id?: string;
  showCalendarIcon?: boolean;
  showWeekdayLabels?: boolean;
  showNavigationIcons?: boolean;
}

/** Parse a date-only ISO value in local calendar time, avoiding UTC day shifts. */
function parseDateOnly(value?: string): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

/** Serialize a local calendar date without converting it through UTC. */
function toDateOnly(date: Date): string {
  return [
    date.getFullYear().toString().padStart(4, "0"),
    (date.getMonth() + 1).toString().padStart(2, "0"),
    date.getDate().toString().padStart(2, "0"),
  ].join("-");
}

/**
 * Ping World calendar picker. Values use YYYY-MM-DD date-only strings so
 * callers do not accidentally shift a selected day across time zones.
 */
export function DatePicker({
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  disabled = false,
  clearable = false,
  placeholder = "Choose a date",
  locale,
  weekStartsOn = 0,
  className,
  id,
  showIcon = true,
  showCalendarIcon = showIcon,
  showWeekdayLabels = true,
  showNavigationIcons = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = true,
}: DatePickerProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const selectedValue = value ?? internalValue;
  const [open, setOpen] = React.useState(false);
  const [viewDate, setViewDate] = React.useState(
    () => parseDateOnly(selectedValue) ?? new Date(),
  );

  React.useEffect(() => {
    const selected = parseDateOnly(selectedValue);
    if (selected) setViewDate(selected);
  }, [selectedValue]);

  const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const firstVisibleDay = new Date(
    viewDate.getFullYear(),
    viewDate.getMonth(),
    1 - ((monthStart.getDay() - weekStartsOn + 7) % 7),
  );
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstVisibleDay);
    date.setDate(firstVisibleDay.getDate() + index);
    return date;
  });

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  }).format(viewDate);
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(2023, 0, 1 + ((weekStartsOn + index) % 7));
    return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(date);
  });
  const selectedDate = parseDateOnly(selectedValue);
  const todayValue = toDateOnly(new Date());
  const displayValue = selectedDate
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(selectedDate)
    : placeholder;

  const changeMonth = (amount: number) => {
    setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  };

  const chooseDate = (date: Date) => {
    const nextValue = toDateOnly(date);
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
    setOpen(false);
  };

  const clearDate = () => {
    if (value === undefined) setInternalValue("");
    onValueChange?.("");
    setOpen(false);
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
            aria-label={selectedDate ? `Selected date: ${displayValue}` : placeholder}
            className={cn(fullWidth && "w-full", "justify-start gap-2 font-normal", compact && "h-7", !showBorder && "border-transparent", !showBackground && "bg-transparent hover:bg-transparent", !selectedDate && "text-muted-foreground", className)}
          />
        }
      >
        {showCalendarIcon && <CalendarDays className="size-4 shrink-0 text-primary" />}
        <span className="truncate">{displayValue}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => changeMonth(-1)}>
            {showNavigationIcons ? <ChevronLeft /> : <span className="sr-only">Previous</span>}
          </Button>
          <div className="min-w-0 text-sm font-semibold" aria-live="polite">{monthLabel}</div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => changeMonth(1)}>
            {showNavigationIcons ? <ChevronRight /> : <span className="sr-only">Next</span>}
          </Button>
        </div>

        {showWeekdayLabels && <div className="mb-1 grid grid-cols-7 gap-1" aria-hidden="true">
          {weekdays.map((weekday, index) => (
            <div key={`${weekday}-${index}`} className="py-1 text-center text-[0.68rem] font-medium text-muted-foreground">
              {weekday}
            </div>
          ))}
        </div>}

        <div className="grid grid-cols-7 gap-1" role="group" aria-label="Choose a day">
          {days.map((date) => {
            const dateValue = toDateOnly(date);
            const inMonth = date.getMonth() === viewDate.getMonth();
            const isSelected = dateValue === selectedValue;
            const isDisabled = (!!min && dateValue < min) || (!!max && dateValue > max);
            return (
              <button
                key={dateValue}
                type="button"
                disabled={isDisabled}
                aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(date)}
                aria-pressed={isSelected}
                onClick={() => chooseDate(date)}
                className={cn(
                  "flex aspect-square min-w-0 items-center justify-center rounded-lg text-sm transition-colors",
                  "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  !inMonth && "text-muted-foreground/45",
                  dateValue === todayValue && !isSelected && "ring-1 ring-primary/45",
                  isSelected && "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
                  isDisabled && "pointer-events-none opacity-25",
                )}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>

        {clearable && selectedValue && (
          <div className="mt-3 flex justify-end border-t border-border pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={clearDate}>
              <X className="size-3.5" /> Clear date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
