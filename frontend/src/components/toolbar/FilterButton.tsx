import type { ComponentPropsWithRef } from 'react';
import { Button } from '@tidemark-security/ux';
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/utils/cn';

type FilterButtonProps = ComponentPropsWithRef<typeof Button> & {
  count: number;
  showCollapse?: boolean;
};

export function FilterButton({
  count, showCollapse, className, 'aria-label': label = 'Filters', ...props
}: FilterButtonProps) {
  // The queue popover supplies aria-expanded through its trigger.
  const expanded = props['aria-expanded'] === true || props['aria-expanded'] === 'true';
  return (
    <Button
      {...props}
      size="medium"
      variant={expanded ? 'brand-primary' : 'neutral-secondary'}
      icon={<SlidersHorizontal />}
      iconRight={(showCollapse ?? expanded) ? <ChevronUp /> : <ChevronDown />}
      aria-label={count ? `${label}, ${count} active` : label}
      className={cn(!expanded && 'border-neutral-border', className)}
    >
      {count ? `Filters ${count}` : 'Filters'}
    </Button>
  );
}
