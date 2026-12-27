"use client";

import * as React from "react";
import { FileUp, FolderOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ControlAppearanceProps } from "./control-appearance";

export interface FilePickerProps extends ControlAppearanceProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  label?: string;
  description?: string;
  className?: string;
  inputId?: string;
  showDropZone?: boolean;
  showBrowseButton?: boolean;
  showSelectedFiles?: boolean;
}

/**
 * Themed local file selection surface. The native file dialog remains the
 * secure OS-owned boundary; the surrounding picker and drag/drop feedback are
 * rendered by Ping World.
 */
export function FilePicker({
  onFilesSelected,
  accept,
  multiple = false,
  disabled = false,
  label = "Choose files",
  description = "Browse your device or drop files here.",
  className,
  inputId,
  showIcon = true,
  showDescription = true,
  showDropZone = true,
  showBrowseButton = true,
  showSelectedFiles = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = true,
}: FilePickerProps) {
  const generatedId = React.useId();
  const id = inputId ?? generatedId;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [selectedNames, setSelectedNames] = React.useState<string[]>([]);

  const publishFiles = React.useCallback((files: File[]) => {
    if (!files.length) return;
    setSelectedNames(files.map((file) => file.name));
    onFilesSelected(files);
  }, [onFilesSelected]);

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    publishFiles(Array.from(event.currentTarget.files ?? []));
    // Permit selecting the same file again after the consumer has processed it.
    event.currentTarget.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    publishFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <div
      className={cn(
        "group relative flex flex-col items-center justify-center text-center transition-colors",
        fullWidth && "w-full",
        compact ? "min-h-24 gap-1 px-2 py-3" : "min-h-36 gap-2 px-4 py-5",
        showDropZone && "rounded-xl border border-dashed",
        showBorder && showDropZone && "border-border",
        showBackground && showDropZone && "bg-muted/20",
        showDropZone && showBorder && (dragging ? "border-primary" : "border-border hover:border-primary/55"),
        showDropZone && showBackground && (dragging ? "bg-primary/10" : "bg-muted/20 hover:bg-muted/35"),
        disabled && "pointer-events-none opacity-50",
        className,
      )}
      onDragEnter={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
      aria-describedby={showDescription ? `${id}-description` : undefined}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        tabIndex={-1}
        onChange={handleInputChange}
      />
      {showIcon && {showIcon && <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {dragging ? <FolderOpen className="size-5" /> : <FileUp className="size-5" />}
      </span>}}
      <div className="min-w-0">
        <p className="text-sm font-medium">{dragging ? "Drop to add files" : label}</p>
        {showDescription && <p id={`${id}-description`} className="mt-1 text-xs text-muted-foreground">{description}</p>}
      </div>
      {showBrowseButton && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => inputRef.current?.click()}>
        {showIcon && <FolderOpen className="size-3.5" />} Browse
      </Button>}
      {showSelectedFiles && selectedNames.length > 0 && (
        <p className="max-w-full truncate text-xs text-muted-foreground" aria-live="polite">
          {selectedNames.length === 1 ? selectedNames[0] : `${selectedNames.length} files selected`}
        </p>
      )}
    </div>
  );
}

/** Compact themed trigger for file selection inside existing toolbars and forms. */
export interface FilePickerButtonProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}

export function FilePickerButton({
  onFilesSelected,
  accept,
  multiple = false,
  disabled = false,
  children,
  className,
  variant = "outline",
  size = "sm",
}: FilePickerButtonProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length) onFilesSelected(files);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={handleChange}
      />
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={disabled}
        className={className}
        onClick={() => inputRef.current?.click()}
      >
        {children}
      </Button>
    </>
  );
}
