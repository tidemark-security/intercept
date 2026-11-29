import { useLayoutEffect, useRef, useState } from 'react';
import { Button, ToggleGroup } from '@tidemark-security/ux';
import { Asterisk, ChevronDown } from 'lucide-react';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import { cn } from '@/utils/cn';
import { getTimelineItemIcon, getTimelineItemLabel } from '@/utils/timelineMapping';

interface TimelineTypeFilterProps {
  types: string[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  inPopover: boolean;
}

export function TimelineTypeFilter({ types, value, onChange, disabled, inPopover }: TimelineTypeFilterProps) {
  const row = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [overflow, setOverflow] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  useLayoutEffect(() => {
    const container = row.current;
    const trigger = more.current;
    if (inPopover || !container || !trigger) return;
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-filter-type]'));

    function fit() {
      if (!container || !trigger) return;
      const width = container.getBoundingClientRect().width;
      if (!width) return;
      const gap = parseFloat(getComputedStyle(container).columnGap);
      const widths = buttons.map(button => button.getBoundingClientRect().width);
      const total = widths.reduce((sum, w) => sum + w + gap, -gap);
      const hidden: string[] = [];
      if (total > width) {
        // Reserve the selected type so the applied filter is visible even after resizing.
        let remaining = width - trigger.getBoundingClientRect().width;
        const active = types.indexOf(value);
        const keepActive = active >= 0 && widths[active] + gap <= remaining;
        if (keepActive) remaining -= widths[active] + gap;
        types.forEach((type, index) => {
          if (keepActive && index === active) return;
          const needed = widths[index] + gap;
          if (!hidden.length && needed <= remaining) remaining -= needed;
          else hidden.push(type);
        });
      }
      if (!hidden.length) setMenuOpen(false);
      setOverflow(previous => previous.length === hidden.length && previous.every((type, i) => type === hidden[i])
        ? previous : hidden);
    }

    fit();
    const observer = new ResizeObserver(fit);
    for (const element of [container, trigger, ...buttons]) observer.observe(element);
    return () => observer.disconnect();
  }, [types, value, inPopover]);

  const hidden = inPopover ? [] : overflow;
  return (
    <div className="rounded-md border border-neutral-border bg-default-background p-0.5">
      <div ref={row} className="relative flex w-full min-w-0 items-center gap-0.5">
        <ToggleGroup
          value={value}
          onValueChange={onChange}
          variant="compact-button"
          className={cn("min-w-0 w-full p-0", inPopover
            ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]"
            : "flex-nowrap justify-start")}
        >
          {types.map(type => {
            const Icon = type === 'all' ? Asterisk : getTimelineItemIcon(type);
            const label = type === 'all' ? 'All Items' : getTimelineItemLabel(type);
            const inMenu = hidden.includes(type);
            return <ToggleGroup.Item key={type} value={type} icon={<Icon />} aria-label={label}
              data-filter-type={type} disabled={disabled || inMenu}
              className={cn(inPopover ? "h-auto min-h-8 min-w-0 justify-start text-left [&>span]:whitespace-normal" : "w-max flex-none",
                inMenu && "invisible absolute left-0 top-0")}>
              {label}
            </ToggleGroup.Item>;
          })}
        </ToggleGroup>
        {!inPopover && <DropdownMenu.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenu.Trigger asChild>
            <Button ref={more} size="small" variant="neutral-secondary" iconRight={<ChevronDown />}
              aria-label="More item types" disabled={disabled || !hidden.length}
              className={cn("h-7 flex-none", !hidden.length && "invisible absolute left-0 top-0")}>
              More
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content aria-label="More item types" align="end" collisionPadding={8}
            className="max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto">
            {hidden.map(type => {
              const Icon = type === 'all' ? Asterisk : getTimelineItemIcon(type);
              return <DropdownMenu.DropdownItem key={type} icon={<Icon />}
                label={type === 'all' ? 'All Items' : getTimelineItemLabel(type)} onSelect={() => onChange(type)} />;
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Root>}
      </div>
    </div>
  );
}
