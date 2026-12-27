"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Ping World checkbox that retains native form semantics and keyboard behavior
 * while rendering its own theme-aware visual indicator.
 */
export function Checkbox({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
  id,
  className,
}: CheckboxProps) {
  return (
    <label className={cn("inline-flex size-6 shrink-0 cursor-pointer items-center justify-center", disabled && "cursor-not-allowed opacity-50", className)}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="flex size-[1.125rem] items-center justify-center rounded-[5px] border border-pw-border bg-pw-surface transition-colors peer-checked:border-pw-primary peer-checked:bg-pw-primary peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-pw-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-pw-bg peer-checked:[&>svg]:opacity-100"
      >
        <Check className="size-3.5 text-white opacity-0 transition-opacity" />
      </span>
    </label>
  );
}
