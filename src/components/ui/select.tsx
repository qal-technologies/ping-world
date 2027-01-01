'use client';

import * as React from 'react';
import { Select as SelectPrimitive } from '@base-ui/react/select';
import { Check, ChevronDown, ChevronUp, Search } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { ControlAppearanceProps } from './control-appearance';

function Select<Value, Multiple extends boolean = false>(
  props: SelectPrimitive.Root.Props<Value, Multiple>,
) {
  return (
    <SelectPrimitive.Root
      data-slot='select'
      {...props}
    />
  );
}

function SelectGroup(props: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot='select-group'
      {...props}
    />
  );
}

function SelectValue(props: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot='select-value'
      {...props}
    />
  );
}

interface SelectTriggerOptions
  extends Pick<
    ControlAppearanceProps,
    'showBorder' | 'showBackground' | 'compact' | 'fullWidth'
  > {
  showChevron?: boolean;
}

function SelectTrigger({
  className,
  children,
  showChevron = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  fullWidth = true,
  ...props
}: SelectPrimitive.Trigger.Props & SelectTriggerOptions) {
  return (
    <SelectPrimitive.Trigger
      data-slot='select-trigger'
      className={cn(
        'pw-glass-trigger inline-flex min-w-0 items-center justify-between gap-2 rounded-lg text-sm outline-none transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/45 disabled:pointer-events-none disabled:opacity-50',
        compact ? 'h-8 px-2' : 'h-9 px-2.5',
        fullWidth && 'w-full',
        showBorder && 'border border-input',
        showBackground && 'bg-background',
        className,
      )}
      {...props}>
      {children}
      {showChevron && (
        <SelectPrimitive.Icon className='shrink-0 text-muted-foreground'>
          <ChevronDown className='size-4' />
        </SelectPrimitive.Icon>
      )}
    </SelectPrimitive.Trigger>
  );
}

interface SelectContentOptions
  extends Pick<
    ControlAppearanceProps,
    'showBorder' | 'showBackground' | 'compact'
  > {
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  /** Add a local search field that filters SelectItem children. Defaults off. */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Show the small scroll-direction hints above and below the options. */
  showScrollHints?: boolean;
}

function getNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getNodeText).join(' ');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getNodeText(node.props.children);
  }
  return '';
}

/** Filter item nodes without changing their keys or the caller's source array. */
function filterSelectChildren(
  nodes: React.ReactNode,
  query: string,
): React.ReactNode {
  if (!query) return nodes;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return React.Children.toArray(nodes).flatMap((child) => {
    if (
      !React.isValidElement<{
        children?: React.ReactNode;
        value?: unknown;
        searchText?: string;
      }>(child)
    ) {
      return [child];
    }
    if (child.type === SelectItem) {
      const label =
        child.props.searchText ??
        String(child.props.value ?? getNodeText(child.props.children));
      return label.toLocaleLowerCase().includes(normalizedQuery) ? [child] : [];
    }
    if (child.type === SelectGroup) {
      const filtered = filterSelectChildren(child.props.children, query);
      return React.Children.count(filtered) > 0 ?
          [React.cloneElement(child, undefined, filtered)]
        : [];
    }
    return [child];
  });
}

function SelectContent({
  className,
  children,
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  searchable = false,
  searchPlaceholder = 'Search options…',
  emptyMessage = 'No matching options',
  showScrollHints = true,
  showBorder = true,
  showBackground = true,
  compact = false,
  ...props
}: SelectPrimitive.Popup.Props & SelectContentOptions) {
  const [query, setQuery] = React.useState('');
  const filteredChildren =
    searchable ? filterSelectChildren(children, query) : children;
  const hasResults = React.Children.count(filteredChildren) > 0;

  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        className='z-[var(--pw-z-dropdown)] outline-none'>
        <SelectPrimitive.Popup
          data-slot='select-content'
          className={cn(
            'max-h-(--available-height) min-w-(--anchor-width) overflow-hidden rounded-xl p-1 text-popover-foreground shadow-xl',
            showBorder && 'border border-border',
            showBackground && 'pw-glass-surface',
            className,
          )}
          {...props}>
          {searchable && (
            <div
              className={cn(
                'flex items-center gap-2 border-b border-border px-2',
                compact ? 'py-1' : 'py-2',
              )}>
              <Search
                aria-hidden='true'
                className='size-4 shrink-0 text-muted-foreground'
              />
              <input
                type='search'
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') event.stopPropagation();
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className='h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground'
              />
            </div>
          )}
          {showScrollHints && (
            <div
              aria-hidden='true'
              className='flex items-center justify-center py-1 text-muted-foreground'>
              <ChevronUp className='size-3' />
            </div>
          )}
          <SelectPrimitive.List
            className={cn(
              'overflow-y-auto',
              compact ? 'max-h-56' : 'max-h-64',
            )}>
            {hasResults ?
              filteredChildren
            : <div
                role='status'
                className='px-3 py-5 text-center text-sm text-muted-foreground'>
                {emptyMessage}
              </div>
            }
          </SelectPrimitive.List>
          {showScrollHints && (
            <div
              aria-hidden='true'
              className='flex items-center justify-center py-1 text-muted-foreground'>
              <ChevronDown className='size-3' />
            </div>
          )}
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

interface SelectItemOptions {
  compact?: boolean;
  /** Alternative text used by searchable SelectContent filtering. */
  searchText?: string;
  showSelectedIndicator?: boolean;
}

function SelectItem({
  className,
  children,
  searchText: _searchText,
  showSelectedIndicator = true,
  compact = false,
  ...props
}: SelectPrimitive.Item.Props & SelectItemOptions) {
  return (
    <SelectPrimitive.Item
      data-slot='select-item'
      className={cn(
        'relative flex cursor-default items-center gap-2 rounded-md text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-40',
        compact ? 'min-h-7 px-2 pr-7' : 'min-h-8 px-2 pr-8',
        className,
      )}
      {...props}>
      <SelectPrimitive.ItemText className='min-w-0 flex-1 truncate'>
        {children}
      </SelectPrimitive.ItemText>
      {showSelectedIndicator && (
        <SelectPrimitive.ItemIndicator className='absolute right-2 inline-flex items-center'>
          <Check className='size-3.5 text-primary' />
        </SelectPrimitive.ItemIndicator>
      )}
    </SelectPrimitive.Item>
  );
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot='select-label'
      className={cn(
        'px-2 py-1.5 text-xs font-semibold text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot='select-separator'
      className={cn('my-1 h-px bg-border', className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
