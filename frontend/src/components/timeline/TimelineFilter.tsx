import React, { useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Button, IconButton, TextField, ToggleGroup } from '@tidemark-security/ux';
import { Asterisk, Check, ChevronUp, Search, X } from 'lucide-react';
import { getPicerlStageIcon, getPicerlStageLabels } from '@/components/misc/PicerlStage';
import { FilterButton, SortDropdown, type SortOption as ToolbarSortOption } from '@/components/toolbar';
import { usePortalContainer } from '@/contexts/PortalContainerContext';
import { isTaskItem, type TimelineItem } from '@/types/timeline';
import { PICERL_STAGES } from '@/types/caseRunbooks';
import { cn } from '@/utils/cn';
import { getTimelineItems } from '@/utils/timelineHelpers';
import { getTimelineItemIcon, getTimelineItemLabel, timelineFilterType } from '@/utils/timelineMapping';
import { TimelineDensityPicker } from './TimelineDensityPicker';
import type { TimelineDetail } from './timelineDetail';
import { EMPTY_FILTERS, selectItemTypes, selectTaskStages, type TimelineFilters } from './timelineFilters';
import styles from './TimelineFilter.module.css';

export type SortOption = 'created_at' | 'timestamp';
export type SortDirection = 'asc' | 'desc';

const TIMELINE_SORT_OPTIONS: readonly ToolbarSortOption<SortOption>[] = [
  { value: 'timestamp', label: 'Event time', directionLabel: { desc: 'Newest first', asc: 'Oldest first' } },
  { value: 'created_at', label: 'Recorded time', directionLabel: { desc: 'Newest recorded first', asc: 'Oldest recorded first' } },
];

type Panel = 'all' | 'type' | 'stage';

export interface TimelineFilterProps {
  items: TimelineItem[];
  filters: TimelineFilters;
  onChange: (filters: TimelineFilters) => void;
  sortBy: SortOption;
  sortDirection: SortDirection;
  onSortChange: (sortBy: SortOption, direction: SortDirection) => void;
  showStages?: boolean;
  detail?: TimelineDetail;
  onDetailChange?: (detail: TimelineDetail) => void;
  inPopover?: boolean;
  leadingContent?: React.ReactNode;
  disabled?: boolean;
  suppressShortcut?: boolean;
}

export function TimelineSearch({ filters, onChange, disabled, suppressShortcut }: Pick<TimelineFilterProps, 'filters' | 'onChange' | 'disabled' | 'suppressShortcut'>) {
  const input = useRef<HTMLInputElement>(null);
  const search = (query: string) => onChange({ ...filters, query });
  React.useEffect(() => {
    if (suppressShortcut) return;
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.isComposing || event.defaultPrevented || !input.current?.getClientRects().length ||
          input.current.disabled || input.current.closest('[inert], [aria-hidden="true"]') ||
          document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role=textbox]')) return;
      event.preventDefault();
      input.current.focus();
      input.current.select();
    }
    window.addEventListener('keydown', focusSearch, true);
    return () => window.removeEventListener('keydown', focusSearch, true);
  }, [suppressShortcut]);

  return <div className={styles.search}>
    <TextField className="w-full" icon={<Search />}>
      <TextField.Input ref={input} type="search" aria-label="Search timeline items" aria-keyshortcuts="/"
        placeholder="Search timeline" className="pr-5 [&::-webkit-search-cancel-button]:hidden"
        value={filters.query} disabled={disabled} onChange={event => search(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          if (filters.query) search('');
          else input.current?.blur();
        }} />
    </TextField>
    {filters.query ? <IconButton type="button" size="small" variant="neutral-tertiary" icon={<X />}
      className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 p-0" aria-label="Clear timeline search"
      onClick={() => { search(''); input.current?.focus(); }} />
      : <kbd aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border border-neutral-border px-1.5 text-caption text-subtext-color">/</kbd>}
  </div>;
}

function FilterChip({ labels, name, expanded, onEdit, onRemove }: {
  labels: string[]; name: string; expanded: boolean; onEdit: () => void; onRemove: () => void;
}) {
  const summary = labels.join(', ');
  return <div className={styles.chip}>
    <button type="button" aria-label={`Edit ${name} filter, ${summary}`} title={summary} aria-expanded={expanded} onClick={onEdit}>
      {labels[0]}{labels.length > 1 && ` +${labels.length - 1}`}{expanded && <ChevronUp size={12} />}
    </button>
    <button type="button" aria-label={`Remove ${name} filter`} onClick={onRemove}><X size={14} /></button>
  </div>;
}

// “All” resets an active group. When starting from “All”, keep only the new selection.
function selectedOptions(current: string[], next: string[]) {
  if (current.length && next.includes('all')) return [];
  return next.filter(value => value !== 'all');
}

function filterOptions(items: TimelineItem[]) {
  const types = new Set<string>();
  const progress = new Map((['all', ...PICERL_STAGES] as const).map(stage => [stage, { done: 0, total: 0 }]));
  function visit(item: TimelineItem) {
    types.add(timelineFilterType(item.type) || 'note');
    if (isTaskItem(item) && item.picerl_stage && progress.has(item.picerl_stage)) {
      for (const stage of ['all', item.picerl_stage] as const) {
        const counts = progress.get(stage)!;
        counts.total++;
        if (item.status === 'DONE') counts.done++;
      }
    }
    if (item.replies) getTimelineItems({ timeline_items: item.replies }).forEach(visit);
  }
  items.forEach(visit);
  return { types: ['all', ...Array.from(types).sort()], progress };
}

export function TimelineFilter({ items, filters, onChange, showStages, sortBy, sortDirection, onSortChange,
  detail, onDetailChange, inPopover = false, leadingContent, suppressShortcut, disabled = false }: TimelineFilterProps) {
  const { types, progress } = useMemo(() => filterOptions(items), [items]);
  const [panel, setPanel] = useState<Panel | null>(inPopover ? 'all' : null);
  const portalContainer = usePortalContainer();
  const panelId = React.useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const { types: selectedTypes, stages, query } = filters;
  const count = selectedTypes.length + stages.length;
  const toggle = (next: Panel) => setPanel(current => current === next ? null : next);
  const closePanel = () => {
    setPanel(null);
    trigger.current?.focus();
  };
  function update(next: TimelineFilters) {
    onChange(next);
    if ((panel === 'type' && !next.types.length) || (panel === 'stage' && !next.stages.length)) closePanel();
  }

  const button = <FilterButton ref={trigger} count={count} showCollapse={panel === 'all'} aria-label="Timeline filters"
    aria-controls={panel ? panelId : undefined} aria-expanded={!!panel} disabled={disabled && !count}
    onClick={event => {
      // A chip opens just one section. The main button switches back to both.
      if (inPopover || (panel && panel !== 'all')) {
        event.preventDefault();
        toggle('all');
      }
    }} />;
  const toolbar = (
    <div className={styles.toolbar}>
      {leadingContent && <div className={inPopover ? 'w-full' : styles.modes}>{leadingContent}</div>}
      <SortDropdown options={TIMELINE_SORT_OPTIONS} sortBy={sortBy} sortOrder={sortDirection}
        defaultOrder="asc" onChange={onSortChange} disabled={disabled} appearance="compact" />
      {detail && onDetailChange && <div role="group" aria-label="Timeline detail">
        <TimelineDensityPicker value={detail} onChange={onDetailChange} labelDisplay="tooltip" />
      </div>}
      {inPopover ? button : <Popover.Trigger asChild>{button}</Popover.Trigger>}
      {selectedTypes.length > 0 && <div ref={chips} className={styles.chips}>
        <FilterChip name="item type" labels={selectedTypes.map(getTimelineItemLabel)} expanded={panel === 'type'}
          onEdit={() => toggle('type')} onRemove={() => update(selectItemTypes(filters, []))} />
        {stages.length > 0 && <>
          <span className="text-caption text-subtext-color">AND</span>
          <FilterChip name="task stage" labels={stages} expanded={panel === 'stage'}
            onEdit={() => toggle('stage')} onRemove={() => update(selectTaskStages(filters, []))} />
        </>}
        <Button size="small" variant="neutral-tertiary" onClick={() => update(EMPTY_FILTERS)}>Clear all</Button>
      </div>}
      {!inPopover && <TimelineSearch suppressShortcut={suppressShortcut} filters={filters} onChange={onChange} disabled={disabled && !query} />}
    </div>
  );
  const options = panel && (
    <div id={panelId} className={styles.panel}>
      {panel !== 'stage' && <div className={styles.section} role="group" aria-label="Item type">
        <span className={styles.label}>Item type</span>
        <ToggleGroup type="multiple" value={selectedTypes.length ? selectedTypes : ['all']} variant="compact-button" className={styles.options}
          onValueChange={values => update(selectItemTypes(filters, selectedOptions(selectedTypes, values)))}>
          {types.map(value => {
            const Icon = value === 'all' ? Asterisk : getTimelineItemIcon(value);
            const label = value === 'all' ? 'All Items' : getTimelineItemLabel(value);
            return <ToggleGroup.Item key={value} value={value} icon={<Icon />} aria-label={label}>{label}</ToggleGroup.Item>;
          })}
        </ToggleGroup>
      </div>}
      {showStages && panel !== 'type' && <div className={styles.section} role="group" aria-label="Task stage">
        <span className={styles.label}>Task stage</span>
        <ToggleGroup type="multiple" value={stages.length ? stages : ['all']} className={cn(styles.options, styles.stages)}
          onValueChange={values => {
            const selected = selectedOptions(stages, values);
            update(selectTaskStages(filters, PICERL_STAGES.filter(stage => selected.includes(stage))));
          }}>
          {Array.from(progress, ([value, { done, total }]) => {
            const selected = value === 'all' ? stages.length === 0 : stages.includes(value);
            const Icon = selected ? Check : value === 'all' ? Asterisk : getPicerlStageIcon(value);
            const label = value === 'all' ? 'All stages' : value;
            const fullLabel = value === 'all' ? 'All Task Stages' : getPicerlStageLabels(value)[0];
            return <ToggleGroup.Item key={value} value={value} icon={<Icon />}
              aria-label={`${fullLabel} ${done}/${total}`}
              tooltip={`${fullLabel} · ${done} complete · ${total - done} open`}>
              {label} <span className="whitespace-nowrap font-caption">{done}/{total}</span>
            </ToggleGroup.Item>;
          })}
        </ToggleGroup>
      </div>}
    </div>
  );

  // Narrow headers already place the entire toolbar in the Timeline controls popover.
  if (inPopover) return <div className={styles.filters}>{toolbar}{options}</div>;

  return <div className={cn(styles.filters, 'border-t border-neutral-border pt-2')}>
    <Popover.Root open={!!panel} onOpenChange={open => setPanel(open ? 'all' : null)}>
      <Popover.Anchor asChild>{toolbar}</Popover.Anchor>
      <Popover.Portal container={portalContainer}>
        <Popover.Content aria-label="Timeline filters" align="start" sideOffset={8} collisionPadding={8}
          className={styles.popover}
          onInteractOutside={event => {
            // Let chip buttons switch sections without dismissing on pointer down.
            if (event.target instanceof Element && chips.current?.contains(event.target.closest('button[aria-expanded]'))) {
              event.preventDefault();
            }
          }}>
          {options}
          <div className="flex items-center justify-between border-t border-neutral-border px-3 py-2">
            <Button size="small" variant="neutral-tertiary" disabled={!count && !query}
              onClick={() => update(EMPTY_FILTERS)}>Clear all</Button>
            <Popover.Close asChild><Button size="small">Done</Button></Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  </div>;
}

export default TimelineFilter;
