"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface RadioGroupOption {
  value: string;
  label: string;
  description?: string;
  swatches?: readonly string[];
  disabled?: boolean;
}

export interface RadioGroupProps {
  options: readonly RadioGroupOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  ariaLabel: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  optionClassName?: string;
}

/**
 * Theme-aware radio selection. Native radio inputs preserve browser form,
 * keyboard, focus and assistive-technology behavior.
 */
export function RadioGroup({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  ariaLabel,
  disabled = false,
  required = false,
  className,
  optionClassName,
}: RadioGroupProps) {
  const generatedName = React.useId();
  const groupName = name ?? generatedName;
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const selectedValue = value ?? internalValue;

  const select = (nextValue: string) => {
    if (value === undefined) setInternalValue(nextValue);
    onValueChange?.(nextValue);
  };

  return (
    <fieldset
      aria-label={ariaLabel}
      className={cn("min-w-0", className)}
      disabled={disabled}
    >
      {options.map((option) => {
        const optionDisabled = disabled || option.disabled === true;
        const selected = selectedValue === option.value;

        return (
          <label
            key={option.value}
            className={cn(
              "group relative flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors",
              "border-pw-border/70 bg-pw-surface/45 hover:border-pw-primary/50 hover:bg-pw-surface-elevated/70",
              "has-[:checked]:border-pw-primary has-[:checked]:bg-pw-primary/10",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-pw-primary/70",
              optionDisabled && "cursor-not-allowed opacity-45 hover:border-pw-border/70 hover:bg-pw-surface/45",
              optionClassName,
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={selected}
              disabled={optionDisabled}
              required={required}
              onChange={() => select(option.value)}
              className="sr-only"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-pw-text">
                {option.label}
              </span>
              {option.description && (
                <span className="mt-0.5 block text-[10px] leading-snug text-pw-muted">
                  {option.description}
                </span>
              )}
            </span>
            {option.swatches && option.swatches.length > 0 && (
              <span className="flex shrink-0 items-center -space-x-1">
                {option.swatches.map((swatch, index) => (
                  <span
                    key={`${option.value}-${index}`}
                    aria-hidden="true"
                    className="size-3.5 rounded-full border border-black/15 ring-1 ring-pw-surface"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </span>
            )}
            <span
              aria-hidden="true"
              className={cn(
                "size-3 shrink-0 rounded-full border border-pw-muted/60 transition-colors",
                selected && "border-[4px] border-pw-primary bg-pw-text",
              )}
            />
          </label>
        );
      })}
    </fieldset>
  );
}
