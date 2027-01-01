"use client"

import * as React from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "@/lib/utils"
import type { ControlAppearanceProps } from "./control-appearance"

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ asChild, ...props }: { asChild?: boolean } & any) {
  return (
    <PopoverPrimitive.Trigger
      asChild={asChild}
      data-slot="popover-trigger"
      {...props}
    />
  )
}

function PopoverPortal({ ...props }: PopoverPrimitive.Portal.Props) {
  return <PopoverPrimitive.Portal data-slot="popover-portal" {...props} />
}

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = false,
  ...props
}: PopoverPrimitive.Popup.Props & Pick<ControlAppearanceProps, "showBorder" | "showBackground" | "compact" | "fullWidth"> & {
  align?: "start" | "center" | "end"
  sideOffset?: number
}) {
  return (
    <PopoverPortal>
      <PopoverPrimitive.Positioner sideOffset={sideOffset} align={align} className="z-[var(--pw-z-dropdown)] outline-none">
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "rounded-xl text-popover-foreground shadow-xl outline-none duration-200 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0",
            fullWidth ? "w-full" : "w-72",
            compact ? "p-2" : "p-4",
            showBorder && "ring-1 ring-foreground/10",
            showBackground && "pw-glass-surface",
            className
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPortal>
  )
}

export { Popover, PopoverTrigger, PopoverContent, PopoverPortal }
