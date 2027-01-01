"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ControlAppearanceProps } from "./control-appearance";

export interface CheckboxProps extends ControlAppearanceProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  showIndicator?: boolean;
}

/** Ping World checkbox with native form semantics and configurable presentation. */
export function Checkbox({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
  id,
  className,
  showIndicator = true,
  showBorder = true,
  showBackground = true,
  compact = false,
}: CheckboxProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", compact ? "size-5" : "size-6", disabled && "opacity-50", className)}>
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
        className={cn(
          "flex items-center justify-center rounded-[5px] transition-colors peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-pw-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-pw-bg",
          compact ? "size-4" : "size-[1.125rem]",
          showBorder && "border border-pw-border",
          showBackground && "bg-pw-surface",
          checked && "border-pw-primary bg-pw-primary",
          showIndicator && "peer-checked:[&>svg]:opacity-100",
        )}
      >
        {showIndicator && <Check className="size-3.5 text-white opacity-0 transition-opacity" />}
      </span>
    </span>
  );
}
