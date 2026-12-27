import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"
import type { ControlAppearanceProps } from "./control-appearance"

function Input({
  className,
  type,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = true,
  ...props
}: React.ComponentProps<"input"> & Pick<ControlAppearanceProps, "showBorder" | "showBackground" | "compact" | "fullWidth">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "min-w-0 rounded-lg px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        compact ? "h-7" : "h-8",
        fullWidth && "w-full",
        showBorder && "border border-input",
        showBackground && "bg-transparent dark:bg-input/30",
        className
      )}
      {...props}
    />
  )
}

export { Input }
