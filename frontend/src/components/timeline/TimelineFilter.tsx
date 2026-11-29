import { timelineDetails, type TimelineDetail } from './timelineDetail';
import React, { useMemo } from 'react';
import { ToggleGroup } from '@tidemark-security/ux';
import type { TimelineItem } from '@/types/timeline';
import { PICERL_STAGES, type PICERLStage } from '@/types/caseRunbooks';
import { getPicerlStageIcon, getPicerlStageLabels } from '@/components/misc/PicerlStage';
import { AdaptiveToggleLabel } from '@/components/timeline/AdaptiveToggleLabel';
import { TimelineTypeFilter } from './TimelineTypeFilter';
import { timelineFilterType } from '@/utils/timelineMapping';
import { getTimelineItems } from '@/utils/timelineHelpers';
import { IconWrapper } from '@/utils/IconWrapper';
import { cn } from '@/utils/cn';
import { Tooltip } from '@/components/overlays/Tooltip';
import { SortDropdown, type SortOption as ToolbarSortOption } from '@/components/toolbar';

import { Asterisk, Group, RotateCcw, Search, Ungroup, ZoomIn, ZoomOut } from 'lucide-react';
export type SortOption = 'created_at' | 'timestamp';
export type SortDirection = 'asc' | 'desc';

const DEFAULT_TIMELINE_SORT_BY: SortOption = 'timestamp';
const DEFAULT_TIMELINE_SORT_DIRECTION: SortDirection = 'asc';
const DEFAULT_TIMELINE_GROUP_SIMILAR = false;

const TIMELINE_SORT_OPTIONS: readonly ToolbarSortOption<SortOption>[] = [
  { value: 'timestamp', label: 'Event time', directionLabel: { desc: 'Newest first', asc: 'Oldest first' } },
  { value: 'created_at', label: 'Recorded time', directionLabel: { desc: 'Newest recorded first', asc: 'Oldest recorded first' } },
];

const DETAIL_OPTIONS = {
  row: { label: 'Row', icon: ZoomOut },
  compact: { label: 'Compact', icon: Search },
  full: { label: 'Full', icon: ZoomIn },
};

type PicerlStageFilterProgress = {
  done: number;
  total: number;
};

const TIMELINE_PICERL_FILTER_ITEM_CLASS_NAME = "min-w-16 basis-28 flex-1 justify-center [&>span]:min-w-0 [&>span]:text-left";

function getSharedLabelIndex(keys: readonly string[], labelIndexes: Record<string, number>): number {
  return keys.reduce((sharedIndex, key) => Math.max(sharedIndex, labelIndexes[key] ?? 0), 0);
}

function isPICERLStage(value: unknown): value is PICERLStage {
  return typeof value === 'string' && (PICERL_STAGES as readonly string[]).includes(value);
}

function renderPicerlStageFilterTooltip(label: string, progress: PicerlStageFilterProgress) {
  const open = Math.max(progress.total - progress.done, 0);

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-caption-bold font-caption-bold text-black">{label}</span>
      <span className="whitespace-nowrap text-caption font-caption text-black">
        {progress.done} complete · {open} open · {progress.total} total
      </span>
    </div>
  );
}

export interface TimelineFilterProps {
  /** All timeline items to derive available filter types from */
  items: TimelineItem[];

  /** Currently selected item type filter (undefined = 'all') */
  selectedType?: string;

  /** Handler for type filter changes */
  onTypeChange: (type: string | undefined) => void;

  /** Current sort field */
  sortBy: SortOption;

  /** Current sort direction */
  sortDirection: SortDirection;

  /** Handler for sort changes */
  onSortChange: (sortBy: SortOption, direction: SortDirection) => void;

  /** Whether to group similar items together */
  groupSimilar?: boolean;

  /** Handler for group similar toggle */
  onGroupSimilarChange?: (enabled: boolean) => void;

  /** Available PICERL stages to show as timeline filters. */
  picerlStages?: PICERLStage[];

  /** Currently selected PICERL stage filter. */
  selectedPICERLStage?: PICERLStage;

  /** Handler for PICERL stage filter changes. */
  onPICERLStageChange?: (stage: PICERLStage | undefined) => void;

  detail?: TimelineDetail;
  onDetailChange?: (detail: TimelineDetail) => void;

  /** Lay out labeled filters in a grid inside the header popover. */
  inPopover?: boolean;

  /** Additional className for the container */
  className?: string;

  /** Optional content shown before the filter/sort controls */
  leadingContent?: React.ReactNode;

  /** Whether the filter controls are disabled */
  disabled?: boolean;
}

interface TimelineFilterControlGroupProps {
  ariaLabel?: string;
  children: React.ReactNode;
  className?: string;
}

function TimelineFilterControlGroup({ ariaLabel, children, className }: TimelineFilterControlGroupProps) {
  return (
    <div role={ariaLabel ? 'group' : undefined} aria-label={ariaLabel} className={cn('flex min-w-0 flex-col', className)}>
      {children}
    </div>
  );
}

interface TimelineCommandButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  children: React.ReactNode;
}

function TimelineCommandButton({
  icon,
  children,
  className,
  disabled = false,
  title,
  type = 'button',
  ...props
}: TimelineCommandButtonProps) {
  const commandTitle = title ?? (typeof children === 'string' || typeof children === 'number' ? String(children) : undefined);
  const button = (
    <button
      className={cn(
        "group/4d0dcf39 flex h-7 w-auto cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent bg-transparent px-2 py-1 hover:bg-neutral-100 active:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 hover:disabled:bg-transparent active:disabled:bg-transparent",
        className,
      )}
      aria-label={commandTitle}
      disabled={disabled}
      type={type}
      {...props}
    >
      <IconWrapper className="text-body font-body text-subtext-color group-hover/4d0dcf39:text-default-font group-active/4d0dcf39:text-default-font group-disabled/4d0dcf39:text-neutral-400">
        {icon}
      </IconWrapper>
      <span className="sr-only whitespace-nowrap text-caption-bold font-caption-bold text-subtext-color group-hover/4d0dcf39:text-default-font group-active/4d0dcf39:text-default-font group-disabled/4d0dcf39:text-neutral-400">
        {children}
      </span>
    </button>
  );

  if (!commandTitle) {
    return button;
  }

  return (
    <Tooltip.Provider delayDuration={0} skipDelayDuration={0}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          {button}
        </Tooltip.Trigger>
        <Tooltip.Content side="bottom" align="center" sideOffset={6}>
          {commandTitle}
        </Tooltip.Content>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

/**
 * TimelineFilter - Provides sort and filter controls for timeline items
 * 
 * Features:
 * - Sort menu for event time and recorded time
 * - Segmented grouping preference control
 * - Dynamic filter toggle group based on actual timeline item types
 * - Shows "All" option plus each unique item type present in timeline
 */
export function TimelineFilter({
  items,
  selectedType,
  onTypeChange,
  sortBy,
  sortDirection,
  onSortChange,
  groupSimilar = false,
  onGroupSimilarChange,
  picerlStages = [],
  selectedPICERLStage,
  onPICERLStageChange,
  detail,
  onDetailChange,
  className,
  inPopover = false,
  leadingContent,
  disabled = false,
}: TimelineFilterProps) {
  // Derive unique item types from the timeline items
  const availableTypes = useMemo(() => {
    const types = new Set<string>();

    const addTypesFromItems = (itemList: TimelineItem[]) => {
      itemList.forEach((item) => {
        const type = timelineFilterType(item.type);
        if (type) {
          types.add(type);
        }
        // Recursively check replies
        const replies = getTimelineItems({ timeline_items: item.replies ?? null });
        if (replies.length > 0) {
          addTypesFromItems(replies);
        }
      });
    };

    addTypesFromItems(items);
    return Array.from(types).sort();
  }, [items]);

  const picerlStageFilterProgress = useMemo(() => {
    const progress = PICERL_STAGES.reduce((acc, stage) => {
      acc[stage] = { done: 0, total: 0 };
      return acc;
    }, {} as Record<PICERLStage, PicerlStageFilterProgress>);

    items.forEach((item) => {
      const stage = (item as TimelineItem & { picerl_stage?: unknown }).picerl_stage;

      if (item.type !== 'task' || !isPICERLStage(stage)) {
        return;
      }

      progress[stage].total += 1;

      if (String((item as TimelineItem & { status?: unknown }).status ?? '').toUpperCase() === 'DONE') {
        progress[stage].done += 1;
      }
    });

    return progress;
  }, [items]);

  const totalPicerlStageFilterProgress = useMemo(() => (
    PICERL_STAGES.reduce<PicerlStageFilterProgress>((total, stage) => {
      total.done += picerlStageFilterProgress[stage].done;
      total.total += picerlStageFilterProgress[stage].total;
      return total;
    }, { done: 0, total: 0 })
  ), [picerlStageFilterProgress]);
  const typeFilterLabelKeys = useMemo(() => ['all', ...availableTypes], [availableTypes]);
  const picerlFilterLabelKeys = useMemo(() => ['all', ...picerlStages], [picerlStages]);
  const [picerlFilterLabelIndexes, setPicerlFilterLabelIndexes] = React.useState<Record<string, number>>({});
  const picerlFilterLabelIndex = getSharedLabelIndex(picerlFilterLabelKeys, picerlFilterLabelIndexes);
  const updatePicerlFilterLabelIndex = React.useCallback((key: string, labelIndex: number) => {
    setPicerlFilterLabelIndexes((current) => (
      current[key] === labelIndex ? current : { ...current, [key]: labelIndex }
    ));
  }, []);
  const isRowDetail = detail === 'row';
  const filtersAreDefault =
    !selectedType &&
    !selectedPICERLStage &&
    sortBy === DEFAULT_TIMELINE_SORT_BY &&
    sortDirection === DEFAULT_TIMELINE_SORT_DIRECTION &&
    (isRowDetail || groupSimilar === DEFAULT_TIMELINE_GROUP_SIMILAR);
  const resetTimelineFilters = React.useCallback(() => {
    onTypeChange(undefined);
    onPICERLStageChange?.(undefined);
    onSortChange(DEFAULT_TIMELINE_SORT_BY, DEFAULT_TIMELINE_SORT_DIRECTION);
    if (!isRowDetail) onGroupSimilarChange?.(DEFAULT_TIMELINE_GROUP_SIMILAR);
  }, [isRowDetail, onGroupSimilarChange, onPICERLStageChange, onSortChange, onTypeChange]);

  React.useEffect(() => {
    const resetAdaptiveLabelIndexes = () => {
      setPicerlFilterLabelIndexes({});
    };

    window.addEventListener('resize', resetAdaptiveLabelIndexes);
    return () => window.removeEventListener('resize', resetAdaptiveLabelIndexes);
  }, []);

  const filterGrid = "grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]";
  const gridItem = "h-auto min-h-8 min-w-0 justify-start text-left [&>span]:whitespace-normal";

  return (
    <div className={cn("w-full min-w-0", !inPopover && "border-t border-neutral-border pt-2 mobile:border-0", className)}>
      <div className={cn("flex w-full min-w-0 flex-wrap items-start gap-2", !inPopover && "mobile:justify-center")}>
        <TimelineFilterControlGroup>
          <div className="flex items-center gap-0.5 rounded-md border border-neutral-border bg-default-background p-0.5">
            <TimelineCommandButton
              disabled={disabled || filtersAreDefault}
              icon={<RotateCcw />}
              onClick={resetTimelineFilters}
            >
              Reset filters
            </TimelineCommandButton>
          </div>
        </TimelineFilterControlGroup>

        {leadingContent ? (
          <TimelineFilterControlGroup>
            {leadingContent}
          </TimelineFilterControlGroup>
        ) : null}

        <TimelineFilterControlGroup>
          <SortDropdown
            options={TIMELINE_SORT_OPTIONS}
            sortBy={sortBy}
            sortOrder={sortDirection}
            defaultOrder={DEFAULT_TIMELINE_SORT_DIRECTION}
            onChange={onSortChange}
            disabled={disabled}
            appearance="compact"
          />
        </TimelineFilterControlGroup>

        {onGroupSimilarChange ? (
          <TimelineFilterControlGroup>
            <ToggleGroup
              value={!isRowDetail && groupSimilar ? 'grouped' : 'ungrouped'}
              labelDisplay="tooltip"
              className="border rounded-md border-neutral-border"
              onValueChange={(value: string) => {
                if (value === 'grouped' || value === 'ungrouped') {
                  onGroupSimilarChange(value === 'grouped');
                }
              }}
            >
              <ToggleGroup.Item disabled={disabled || isRowDetail} icon={<Group />} value="grouped" className="w-auto">
                Group Similar Items
              </ToggleGroup.Item>
              <ToggleGroup.Item disabled={disabled || isRowDetail} icon={<Ungroup />} value="ungrouped" className="w-auto">
                Ungroup Similar Items
              </ToggleGroup.Item>
            </ToggleGroup>
          </TimelineFilterControlGroup>
        ) : null}

        {detail && onDetailChange && (
          <TimelineFilterControlGroup ariaLabel="Timeline detail">
            <ToggleGroup
              value={detail}
              labelDisplay="tooltip"
              className="border border-neutral-border"
              onValueChange={value => {
                const selected = timelineDetails.find(option => option === value);
                if (selected) onDetailChange(selected);
              }}
            >
              {timelineDetails.map(option => {
                const { icon: Icon, label } = DETAIL_OPTIONS[option];
                return <ToggleGroup.Item key={option} value={option} icon={<Icon />}>{label}</ToggleGroup.Item>;
              })}
            </ToggleGroup>
          </TimelineFilterControlGroup>
        )}

        <TimelineFilterControlGroup ariaLabel="Item type" className={inPopover ? "w-full gap-1" : "flex-[1_1_16rem]"}>
          {inPopover && <span className="text-caption-bold font-caption-bold text-subtext-color">Item type</span>}
          <TimelineTypeFilter
            types={typeFilterLabelKeys}
            value={selectedType || 'all'}
            onChange={value => onTypeChange(value === 'all' ? undefined : value)}
            disabled={disabled}
            inPopover={inPopover}
          />
        </TimelineFilterControlGroup>

        {onPICERLStageChange && picerlStages.length > 0 ? (
          <TimelineFilterControlGroup ariaLabel="Task stage" className="w-full gap-1">
            {inPopover && <span className="text-caption-bold font-caption-bold text-subtext-color">Task stage</span>}
            <ToggleGroup
              value={selectedPICERLStage || 'all'}
              variant="compact-button"
              className={cn("w-full rounded-md border border-neutral-border", inPopover && filterGrid)}
              onValueChange={(value: string) => {
                if (value === 'all') {
                  onPICERLStageChange(undefined);
                  return;
                }
                if ((PICERL_STAGES as string[]).includes(value)) {
                  onTypeChange('task');
                  onPICERLStageChange(value as PICERLStage);
                }
              }}
            >
              {(['all', ...picerlStages] as const).map((stage) => {
                const Icon = stage === 'all' ? Asterisk : getPicerlStageIcon(stage);
                const stageFilterLabels = stage === 'all' ? ['All Task Stages', 'All'] : getPicerlStageLabels(stage);
                const progress = stage === 'all' ? totalPicerlStageFilterProgress : picerlStageFilterProgress[stage];

                return (
                  <ToggleGroup.Item
                    disabled={disabled}
                    icon={<Icon />}
                    key={stage}
                    value={stage}
                    aria-label={`${stageFilterLabels[0]} ${progress.done}/${progress.total}`}
                    tooltip={renderPicerlStageFilterTooltip(stageFilterLabels[0], progress)}
                    className={inPopover ? gridItem : TIMELINE_PICERL_FILTER_ITEM_CLASS_NAME}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {inPopover ? stageFilterLabels[0] : <AdaptiveToggleLabel
                        labels={stageFilterLabels}
                        labelIndex={picerlFilterLabelIndex}
                        onLabelIndexChange={(labelIndex) => updatePicerlFilterLabelIndex(stage, labelIndex)}
                        srLabel={stageFilterLabels[0]}
                        className="flex-1"
                      />}
                      <span className="text-caption font-caption opacity-80">
                        {progress.done}/{progress.total}
                      </span>
                    </span>
                  </ToggleGroup.Item>
                );
              })}
            </ToggleGroup>
          </TimelineFilterControlGroup>
        ) : null}
      </div>
    </div>
  );
}

export default TimelineFilter;
