import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown } from 'lucide-react';
import { Button } from '@tidemark-security/ux';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import type { SortOrder } from '@/types/filters';
import { cn } from '@/utils/cn';

export interface SortOption<Field extends string = string> {
  value: Field;
  label: string;
  directionLabel?: Record<SortOrder, string>;
}

const directions = [
  { value: 'desc', icon: ArrowDown, label: 'descending' },
  { value: 'asc', icon: ArrowUp, label: 'ascending' },
] as const;

export function SortDropdown<Field extends string>({
  options, sortBy, sortOrder, defaultOrder = 'desc', onChange, disabled, appearance = 'default',
}: {
  options: readonly SortOption<Field>[];
  sortBy?: Field | null;
  sortOrder?: SortOrder | null;
  defaultOrder?: SortOrder;
  onChange: (sortBy: Field, sortOrder: SortOrder) => void;
  disabled?: boolean;
  appearance?: 'default' | 'compact';
}) {
  const defaultOption = options[0];
  if (!defaultOption) return null;

  const selectedField = sortBy ?? defaultOption.value;
  const selectedOrder = sortOrder ?? defaultOrder;
  const selectedOption = options.find(option => option.value === selectedField);
  const label = selectedOption?.directionLabel?.[selectedOrder] ?? selectedOption?.label ?? 'Default';
  const modified = selectedField !== defaultOption.value || selectedOrder !== defaultOrder;
  const compact = appearance === 'compact';

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          icon={<ArrowUpDown />}
          iconRight={<ChevronDown />}
          size={compact ? 'small' : 'medium'}
          variant={modified ? 'brand-secondary' : 'neutral-secondary'}
          aria-label={`Sort ${label}`}
          data-modified-indicator={modified || undefined}
          title={label}
          disabled={disabled}
          className={cn(
            'min-w-0 [&>span:not(:has(svg))]:truncate',
            compact ? 'h-[34px] max-w-full border-neutral-border hover:bg-neutral-100 active:bg-neutral-50' : 'max-w-[42%]',
            compact && !modified && '[&>span]:text-subtext-color',
          )}
        >
          {label}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content side="bottom" align="end" sideOffset={6} collisionPadding={8}>
        {options.flatMap(option => directions.map(({ value, icon: DirectionIcon, label }) => (
          <DropdownMenu.DropdownItem
            key={`${option.value}:${value}`}
            icon={selectedField === option.value && selectedOrder === value ? <Check /> : <DirectionIcon />}
            label={option.directionLabel?.[value] ?? `${option.label}, ${label}`}
            onSelect={() => onChange(option.value, value)}
          />
        )))}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
