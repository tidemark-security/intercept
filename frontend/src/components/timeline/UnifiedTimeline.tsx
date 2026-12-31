import { TimelineEntryCard } from './entry/TimelineEntryCard';
import { getLinkedTaskData } from './timelineItemMetadata';
import { timelineItemStatusClass } from '@/components/data-display/TimelineItemAppearance';
import { IconButton } from '@/components/buttons/IconButton';
import { SkeletonText } from '@/components/feedback/SkeletonText';
import { TimelineEntries } from './entry/TimelineEntries';
import { isTimelineSurfaceClick, readTimelineDetail, storeTimelineDetail, timelineDetails, type TimelineDetail } from './timelineDetail';
import React, { useState, useMemo, useRef } from 'react';
import { EntityHeader, type SortOption, type SortDirection, type TimelineViewMode } from '@/components/entities/EntityHeader';
import { QuickTerminal } from '@/components/forms/QuickTerminal';
import { TimelineGraphView } from '@/components/timeline/TimelineGraphView';
import { InlineReplyTerminal } from '@/components/timeline/InlineReplyTerminal';
import {
  getLinkedEntityCollapseKey,
  isLinkedEntityTimelineItem,
  loadLinkedEntityCollapseState,
  saveLinkedEntityCollapseState,
  type LinkedEntityCollapseState,
} from '@/components/timeline/linkedEntityCollapse';
import { createTimelineMatcher, EMPTY_FILTERS, selectTaskStages } from './timelineFilters';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { usePresence } from '@/contexts/WebSocketContext';
import { useBreakpointContext } from '@/contexts/BreakpointContext';
import { useResolvedLinkTemplates } from '@/hooks/useUserLinkTemplates';
import { TriageRecommendationCard } from '@/components/triage/TriageRecommendationCard';
import { PicerlStage } from '@/components/misc/PicerlStage';
// Import handlers to ensure they're registered
import '@/components/timeline/eventHandlers';
import type { UnifiedTimelineProps, UnifiedEntity, TimelineReplyDraft } from './UnifiedTimeline.types';
import { isTaskItem, type TimelineItem } from '@/types/timeline';
import type { TimelineItemType } from '@/types/drafts';
import type { AlertRead } from '@/types/generated/models/AlertRead';
import type { AlertReadWithCase } from '@/types/generated/models/AlertReadWithCase';
import type { AlertStatus } from '@/types/generated/models/AlertStatus';
import InterceptLogo from '@/assets/Intercept-Green.svg';
import { QueueSearchHighlightScope } from '@/components/search/QueueSearchHighlight';
import InterceptLogoBlack from '@/assets/Intercept-Black.svg';
import { ContextCard } from '@/components/cards/ContextCard';
import { EntityMetadataCard } from '@/components/cards/EntityMetadataCard';
import { Button } from '@/components/buttons/Button';
import { Dialog } from "@/components/overlays/Dialog";
import { CarouselControl } from "@/components/navigation/CarouselControl";
import { findTimelineItem } from "@/utils/timelineUtils";
import { pointToItem } from "@/components/navigation/navigationTarget";
import { compareTimelineItems, getTimelineItems } from "@/utils/timelineHelpers";
import { SessionContext } from '@/contexts/sessionContext';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/utils/cn';
import { PICERL_STAGES, type PICERLStage } from '@/types/caseRunbooks';
import { Badge } from '@/components/data-display/Badge';
import type { TaskRead } from '@/types/generated/models/TaskRead';
import { ArrowRight, ChevronDown, ChevronUp, Pencil } from 'lucide-react';

const TIMELINE_VIEW_STORAGE_KEY = 'intercept.timeline-view';
const SWIMLANE_GRID_MIN_WIDTH = 1120;
function getTimelineViewStorageKey(entityType: 'case' | 'task', entityId: number): string {
  return `${TIMELINE_VIEW_STORAGE_KEY}.${entityType}.${entityId}`;
}

function isPICERLStage(value: unknown): value is PICERLStage {
  return typeof value === 'string' && (PICERL_STAGES as readonly string[]).includes(value);
}

function getPICERLStage(item: TimelineItem): PICERLStage | null {
  const stage = isTaskItem(item) ? item.picerl_stage : null;
  return isPICERLStage(stage) ? stage : null;
}

function SwimlaneTaskCard({
  item,
  size,
  entityId,
  entityType,
  sortBy,
  onOpenTask,
}: {
  item: TimelineItem;
  size: 'compact' | 'row';
  entityId: number;
  entityType: 'case' | 'task';
  sortBy: SortOption;
  onOpenTask?: (task: TaskRead) => void;
}) {
  const task = getLinkedTaskData(item);
  if (!task || !isTaskItem(item)) return null;
  const edit = task.id && onOpenTask ? () => onOpenTask(task) : undefined;
  // The lane heading already identifies the stage. Keep the original task for editing.
  const preview = {
    ...item,
    picerl_stage: null,
    description: item.description?.trim() === item.title?.trim() ? null : item.description,
  };

  return (
    <div
      data-timeline-surface
      className={cn('min-w-0 shrink-0 bg-default-background', timelineItemStatusClass(item))}
      onClick={edit && ((event) => {
        if (isTimelineSurfaceClick(event)) edit();
      })}
    >
      <TimelineEntryCard
        item={preview}
        entityId={entityId}
        entityType={entityType}
        sortBy={sortBy}
        size={size}
        resolveLinkTemplates={false}
        embed={{ className: edit && 'cursor-pointer hover:bg-neutral-500/10' }}
        menu={edit && <IconButton
          size="small"
          variant="neutral-tertiary"
          aria-label={`Edit task ${task.human_id || task.title}`}
          title="Edit task"
          icon={<Pencil />}
          onClick={edit}
        />}
      />
    </div>
  );
}

// Cache the natural Compact height while rows are shown. Measuring the shorter
// rows to decide when to switch back would cause the two layouts to oscillate.
function useLaneDensity(items: TimelineItem[], boardRef: React.RefObject<HTMLDivElement | null>) {
  const viewport = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const compact = useRef<{ items: TimelineItem[]; width: number; height: number } | null>(null);
  const [rows, setRows] = useState(false);

  React.useLayoutEffect(() => {
    const lane = viewport.current;
    const content = stack.current;
    const board = boardRef.current;
    const grid = board?.firstElementChild;
    if (!lane || !content || !board || !grid) return;
    const measure = () => {
      if (!board.clientHeight) return;
      // Exclude the shared header, padding and (on mobile) carousel controls.
      // A taller neighboring column must not increase the available budget.
      const available = board.clientHeight - (grid.clientHeight - lane.clientHeight);
      if (!rows) compact.current = { items, width: lane.offsetWidth, height: content.offsetHeight };
      const previous = compact.current;
      setRows(previous?.items === items && previous.width === lane.offsetWidth && previous.height > available);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    observer.observe(grid);
    observer.observe(lane);
    observer.observe(content);
    return () => observer.disconnect();
  }, [items, rows, boardRef]);

  return { viewport, stack, size: rows ? 'row' : 'compact' } as const;
}

function SwimlaneLane({
  boardRef,
  stage,
  stageItems,
  selectedStages,
  onSelectStage,
  entityId,
  entityType,
  sortBy,
  onOpenTask,
  className,
}: {
  boardRef: React.RefObject<HTMLDivElement | null>;
  stage: PICERLStage;
  stageItems: TimelineItem[];
  selectedStages: PICERLStage[];
  onSelectStage: (stages: PICERLStage[]) => void;
  entityId: number;
  entityType: 'case' | 'task';
  sortBy: SortOption;
  onOpenTask?: (task: TaskRead) => void;
  className?: string;
}) {
  const { viewport, stack, size } = useLaneDensity(stageItems, boardRef);
  const selected = selectedStages.includes(stage);
  const muted = selectedStages.length > 0 && !selected;

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col border border-solid border-neutral-border bg-neutral-50 px-3 pb-3 [container:swimlane/inline-size]",
        muted && "opacity-45",
        className,
      )}
    >
      <button
        type="button"
        className="sticky top-0 z-10 flex min-h-8 min-w-0 shrink-0 items-center justify-between gap-2 bg-neutral-50 pb-3 pt-4 text-left"
        aria-pressed={selected}
        onClick={() => onSelectStage(selected
          ? selectedStages.filter(value => value !== stage)
          : [...selectedStages, stage])}
      >
        <PicerlStage stage={stage} className="min-w-0 flex-1" />
        <Badge variant="neutral">{String(stageItems.length)}</Badge>
      </button>
      {stageItems.length ? (
        <div ref={viewport} className="min-w-0 grow">
          <div ref={stack} className={cn("flex flex-col", size === 'row' ? 'gap-1' : 'gap-2')}>
            {stageItems.map((item) => (
              <SwimlaneTaskCard
                key={item.id}
                item={item}
                size={size}
                entityId={entityId}
                entityType={entityType}
                sortBy={sortBy}
                onOpenTask={onOpenTask}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center border border-dashed border-neutral-border px-2 text-center text-caption font-caption text-subtext-color">
          No staged tasks
        </div>
      )}
    </section>
  );
}

function PICERLSwimlaneView({
  stagedItems,
  query,
  selectedStages,
  onSelectStage,
  entityId,
  entityType,
  sortBy,
  onOpenTask,
}: {
  stagedItems: TimelineItem[];
  query: string;
  selectedStages: PICERLStage[];
  onSelectStage: (stages: PICERLStage[]) => void;
  entityId: number;
  entityType: 'case' | 'task';
  sortBy: SortOption;
  onOpenTask?: (task: TaskRead) => void;
}) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [availableWidth, setAvailableWidth] = React.useState<number | null>(null);
  const lanes = useMemo(() => PICERL_STAGES.map(stage => stagedItems.filter(item => getPICERLStage(item) === stage)), [stagedItems]);
  // Paging the narrow board must never overwrite a multi-stage filter.
  const mobileStages = selectedStages.length
    ? PICERL_STAGES.filter(stage => selectedStages.includes(stage))
    : PICERL_STAGES;
  const [pageStage, setPageStage] = useState<PICERLStage>();
  React.useLayoutEffect(() => setPageStage(undefined), [selectedStages, query]);
  const mobileStage = pageStage && mobileStages.includes(pageStage) ? pageStage
    : (query && mobileStages.find(stage => lanes[PICERL_STAGES.indexOf(stage)].length)) || mobileStages[0];
  const mobileStageIndex = mobileStages.indexOf(mobileStage);
  // Mount lanes after the board ref is attached so even the first lane can
  // observe its height and switch density as the filter panel opens.
  React.useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const updateAvailableWidth = () => {
      setAvailableWidth(container.getBoundingClientRect().width);
    };

    updateAvailableWidth();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateAvailableWidth);
      return () => window.removeEventListener('resize', updateAvailableWidth);
    }

    const ResizeObserverCtor = ResizeObserver as unknown as {
      new (callback: ResizeObserverCallback): ResizeObserver;
    };
    const resizeObserver = new ResizeObserverCtor(() => {
      updateAvailableWidth();
    });
    resizeObserver.observe(container);

    return () => resizeObserver.disconnect();
  }, []);

  const selectMobileStageIndex = (index: number) => {
    setPageStage(mobileStages[(index + mobileStages.length) % mobileStages.length]);
  };

  return (
    <div
      ref={containerRef}
      aria-label="PICERL swimlane"
      className="h-full min-h-0 w-full"
    >
      {availableWidth === null ? null : availableWidth < SWIMLANE_GRID_MIN_WIDTH ? (
        <div className="flex min-h-full w-full flex-col gap-2 p-6 mobile:p-0">
          <SwimlaneLane
            key={mobileStage}
            boardRef={containerRef}
            stage={mobileStage}
            stageItems={lanes[PICERL_STAGES.indexOf(mobileStage)]}
            selectedStages={selectedStages}
            onSelectStage={onSelectStage}
            entityId={entityId}
            entityType={entityType}
            sortBy={sortBy}
            onOpenTask={onOpenTask}
            className="w-full grow"
          />
          {mobileStages.length > 1 && <CarouselControl
            count={mobileStages.length}
            index={mobileStageIndex}
            onPrevious={() => selectMobileStageIndex(mobileStageIndex - 1)}
            onNext={() => selectMobileStageIndex(mobileStageIndex + 1)}
            onSelect={selectMobileStageIndex}
            itemLabel="PICERL lane"
            size="medium"
            className="sticky bottom-0 z-10 flex-none self-center bg-default-background"
          />}
        </div>
      ) : (
        <div className="grid min-h-full grid-cols-6 gap-3 p-6">
          {PICERL_STAGES.map((stage, index) => {
            const stageItems = lanes[index];
            return (
              <SwimlaneLane
                key={stage}
                boardRef={containerRef}
                stage={stage}
                stageItems={stageItems}
                selectedStages={selectedStages}
                onSelectStage={onSelectStage}
                entityId={entityId}
                entityType={entityType}
                sortBy={sortBy}
                onOpenTask={onOpenTask}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function TimelinePlaceholder() {
  const { resolvedTheme } = useTheme();
  const logoSrc = resolvedTheme === 'dark' ? InterceptLogo : InterceptLogoBlack;

  return (
    <div
      data-timeline-placeholder
      className="flex grow shrink-0 basis-0 flex-col items-center justify-center gap-2 self-stretch rounded-md px-12 py-12"
    >
      <img className="flex-none" src={logoSrc} alt="Intercept Logo" />
    </div>
  );
}

function TimelineSkeleton({ detail, entityType }: Pick<UnifiedTimelineProps, 'entityType'> & { detail: TimelineDetail }) {
  const row = detail === 'row';
  const full = detail === 'full';
  return (
    <div role="status" className="h-full w-full overflow-hidden p-6 mobile:p-2">
      <span className="sr-only">Loading {entityType} details...</span>
      <div aria-hidden="true" className="flex flex-col gap-6 mobile:gap-2 motion-reduce:[&_*]:animate-none">
        <div className={cn("grid gap-3 p-3", full ? "border border-neutral-border" : "bg-neutral-500/5")}>
          <SkeletonText className="w-2/5 max-w-72" />
          {full && <SkeletonText className="h-16 w-3/4" />}
          <div className="flex gap-3 border-t border-neutral-border pt-3">
            <SkeletonText className="w-1/5 max-w-40" />
            <SkeletonText className="w-1/4 max-w-52" />
          </div>
          <SkeletonText size="label" className="w-5/6" />
        </div>
        <div className={cn("grid", full && "gap-3")}>
          {Array.from({ length: row ? 8 : 4 }, (_, index) => (
            <div key={index} className={cn("grid gap-3 border-neutral-border p-3", full ? "border" : "border-t")}>
              <div className="flex items-center gap-3">
                <SkeletonText className="w-1/5 max-w-36" />
                {row && <SkeletonText size="label" className={index % 2 ? "w-1/4" : "w-2/5"} />}
                <SkeletonText size="label" className="ml-auto w-1/5 max-w-32" />
              </div>
              {!row && <SkeletonText className={index % 2 ? "w-1/2" : "w-2/3"} />}
              {full && <SkeletonText size="label" className="w-1/3" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * UnifiedTimeline - Displays entity details, timeline items, and quick terminal
 * 
 * Features:
 * - Entity header with assignment controls
 * - Entity details summary card (separate from timeline)
 * - Timeline with recursive rendering of items and replies
 * - Support for various item types (system, actor, note, etc.)
 * - Quick terminal for rapid note creation
 * - Mobile back button for navigation
 * - Auto-scroll to new items
 * - Read-only preview mode support
 * 
 * @example
 * ```tsx
 * <UnifiedTimeline
 *   entityDetail={alertDetail}
 *   entityType="alert"
 *   selectedEntityId={selectedAlertId}
 *   currentUser={currentUser}
 *   isLoading={isLoadingDetail}
 *   error={detailError}
 *   users={users}
 *   usersLoading={isLoadingUsers}
 *   isUpdating={updateAlertMutation.isPending}
 *   onFlagItem={handleFlagItem}
 *   // ... other handlers
 * />
 * ```
 */
export function UnifiedTimeline(props: UnifiedTimelineProps) {
  if (props.selectedEntityId === null) {
    return <TimelinePlaceholder />;
  }

  return (
    <QueueSearchHighlightScope query={props.searchQuery ?? ""}>
      <UnifiedTimelineInner {...props} selectedEntityId={props.selectedEntityId} />
    </QueueSearchHighlightScope>
  );
}

function UnifiedTimelineInner({
  entityDetail,
  alertDetailLayout = { triage: "embed", context: "embed" },
  entityType,
  selectedEntityId,
  currentUser,
  isLoading,
  error,
  users,
  usersLoading,
  isUpdating,
  isOverlayOpen = false,
  mode = 'editable',
  onFlagItem,
  onHighlightItem,
  onEditItem,
  onEditLinkedTask,
  onDeleteItem,
  onAssignToMe,
  onAssignToUser,
  onUnassign,
  onCloseEntity,
  onCloseCaseWithDetails,
  onReopenEntity,
  onUpdateTags,
  onOpenEntity,
  onLinkToCase,
  onUnlinkFromCase,
  onEditEntity,
  onQuickTerminalSubmit,
  onSlashCommand,
  onAddNote,
  onMenuItemSelect,
  onPasteFiles,
  isSubmittingNote,
  showAiChatButton,
  onAiChatClick,
  onBackToList,
  replyState,
  onAcceptTriageRecommendation,
  onRejectTriageRecommendation,
  onScrollToTimelineItem,
  onNavigateToCase,
  isAcceptingRecommendation,
  isRejectingRecommendation,
  acceptRecommendationError,
  onRetryTriage,
  onRerunTriage,
  onRequestTriage,
  isEnqueuingTriage,
  isTriageEnabled,
}: UnifiedTimelineProps) {
  const { resolvedTheme } = useTheme();
  const { isMobile, isTablet } = useBreakpointContext();
  const isDarkTheme = resolvedTheme === 'dark';
  const isCompactHeader = isMobile || isTablet;
  const presenceViewers = usePresence(entityType, selectedEntityId);

  const localReplyState = useState<TimelineReplyDraft | null>(null);
  const [reply, setReply] = replyState ?? localReplyState;
  React.useEffect(() => setReply(null), [entityType, selectedEntityId, setReply]);
  const replyTrigger = useRef<HTMLElement | null>(null);
  const closeReply = React.useCallback(() => {
    setReply(null);
    replyTrigger.current?.focus({ preventScroll: true });
  }, [setReply]);

  // Ref for the scrollable timeline items container (for scroll-based hide/show on mobile)
  const timelineScrollRef = useRef<HTMLDivElement>(null);

  const isReadOnly = mode === 'readonly';
  const isEditable = mode === 'editable';
  const canReviewTriage = isEditable && !!onAcceptTriageRecommendation && !!onRejectTriageRecommendation;
  const canRequestTriage = isEditable && !!onRequestTriage;

  const activeReplyParentId = reply?.parentId ?? null;
  // Handle Escape key to exit reply mode
  React.useEffect(() => {
    if (!activeReplyParentId || isOverlayOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeReply();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeReplyParentId, isOverlayOpen, closeReply]);

  const headerLinkContext = useMemo<Record<string, unknown>>(() => ({
    surface: 'entity',
    type: entityType,
    entity_type: entityType,
    id: selectedEntityId,
    entity_id: selectedEntityId,
    human_id: entityDetail?.human_id,
    title: entityDetail?.title,
    status: entityDetail?.status,
    priority: (entityDetail as any)?.priority,
    assignee: (entityDetail as any)?.assignee,
    source: (entityDetail as any)?.source,
    tags: (entityDetail as any)?.tags,
    created_at: (entityDetail as any)?.created_at,
    updated_at: (entityDetail as any)?.updated_at,
  }), [
    entityDetail,
    entityType,
    selectedEntityId,
  ]);
  const { data: headerLinks = [] } = useResolvedLinkTemplates(
    headerLinkContext,
    Boolean(entityDetail),
    { surface: 'entity', entity_type: entityType },
  );

  const linkedCaseAlerts = useMemo(() => {
    if (entityType !== 'case') {
      return [];
    }

    const alerts = (entityDetail as any)?.alerts as Array<AlertRead> | undefined;
    if (!alerts || !Array.isArray(alerts)) {
      return [];
    }

    return alerts.map((alert) => ({
      id: alert.id,
      human_id: alert.human_id,
      title: alert.title,
      status: alert.status as AlertStatus,
    }));
  }, [entityDetail, entityType]);

  const linkedTaskCount = useMemo(() => {
    if (entityType !== 'case') {
      return 0;
    }

    const timelineItems = getTimelineItems(entityDetail);
    const taskIdSet = new Set<number>();
    timelineItems.forEach((item) => {
      if (item.type === 'task' && typeof (item as any).task_id === 'number') {
        taskIdSet.add((item as any).task_id);
      }
    });
    return taskIdSet.size;
  }, [entityDetail, entityType]);

  const caseTags = useMemo(() => {
    if (entityType !== 'case') {
      return [];
    }
    return entityDetail?.tags || [];
  }, [entityDetail?.tags, entityType]);

  const supportsGraphView = entityType === 'case' || entityType === 'task';

  const detailKey = selectedEntityId == null ? null : `intercept.timeline-detail.${entityType}.${selectedEntityId}`;
  const [metadataExpanded, setMetadataExpanded] = useState(false);
  React.useEffect(() => setMetadataExpanded(false), [detailKey]);
  const [detailChoice, setDetailChoice] = useState<{ key: string | null; value: TimelineDetail }>();
  const defaultDetail = React.useContext(SessionContext)?.user?.default_timeline_density ?? 'full';
  const rememberedDetail = useMemo(() => readTimelineDetail(detailKey, timelineDetails, defaultDetail), [detailKey, defaultDetail]);
  const detail = detailChoice?.key === detailKey ? detailChoice.value : rememberedDetail;
  const detailAnchor = useRef<{ id: string; top: number } | null>(null);

  function changeTimelineDetail(value: TimelineDetail) {
    const container = timelineScrollRef.current;
    // At the top, keep the entire metadata card visible when its height changes.
    if (container && container.scrollTop > 0 && value !== detail) {
      const top = container.getBoundingClientRect().top;
      const item = Array.from(container.querySelectorAll('[id^="timeline-item-"]')).find(element =>
        element.getBoundingClientRect().bottom > top);
      if (item) detailAnchor.current = { id: item.id, top: item.getBoundingClientRect().top };
    }
    setDetailChoice({ key: detailKey, value });
    storeTimelineDetail(detailKey, value);
  }

  React.useLayoutEffect(() => {
    const anchor = detailAnchor.current;
    const container = timelineScrollRef.current;
    detailAnchor.current = null;
    if (!anchor || !container) return;
    const item = document.getElementById(anchor.id);
    if (item && container.contains(item)) {
      container.scrollTop += item.getBoundingClientRect().top - anchor.top;
    }
  }, [detail]);

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const matchesItem = useMemo(() => createTimelineMatcher(filters), [filters]);
  const filtering = !!(filters.types.length || filters.query.trim());
  React.useEffect(() => setFilters(EMPTY_FILTERS), [entityType, selectedEntityId]);
  React.useLayoutEffect(() => {
    if (timelineScrollRef.current) timelineScrollRef.current.scrollTop = 0;
  }, [filters]);
  const [sortBy, setSortBy] = useState<SortOption>('timestamp');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [timelineViewMode, setTimelineViewMode] = useState<TimelineViewMode>('timeline');
  const [linkedEntityCollapseState, setLinkedEntityCollapseState] = useState<LinkedEntityCollapseState>(() =>
    typeof window === 'undefined' ? {} : loadLinkedEntityCollapseState(window.localStorage)
  );
  const defaultCollapsedCaseIdRef = useRef<number | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    setLinkedEntityCollapseState(loadLinkedEntityCollapseState(window.localStorage));
  }, []);

  const updateLinkedEntityCollapseState = React.useCallback((updater: (current: LinkedEntityCollapseState) => LinkedEntityCollapseState) => {
    setLinkedEntityCollapseState((current) => {
      const next = updater(current);

      if (typeof window !== 'undefined') {
        saveLinkedEntityCollapseState(next, window.localStorage);
      }

      return next;
    });
  }, []);

  const handleLinkedEntityCollapseChange = React.useCallback((collapseKey: string, isCollapsed: boolean) => {
    updateLinkedEntityCollapseState((current) => ({
      ...current,
      [collapseKey]: isCollapsed,
    }));
  }, [updateLinkedEntityCollapseState]);

  const updateTimelineViewMode = React.useCallback((nextMode: TimelineViewMode) => {
    setTimelineViewMode(nextMode);

    if (!supportsGraphView || selectedEntityId === null || typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(
      getTimelineViewStorageKey(entityType, selectedEntityId),
      nextMode,
    );
  }, [entityType, selectedEntityId, supportsGraphView]);

  React.useEffect(() => {
    if (!supportsGraphView || selectedEntityId === null || typeof window === 'undefined') {
      setTimelineViewMode('timeline');
      return;
    }

    const persistedMode = window.localStorage.getItem(
      getTimelineViewStorageKey(entityType, selectedEntityId),
    );

    setTimelineViewMode(persistedMode === 'graph' || persistedMode === 'swimlane' ? persistedMode : 'timeline');
  }, [entityType, selectedEntityId, supportsGraphView]);

  const handleSortChange = (newSortBy: SortOption, newDirection: SortDirection) => {
    setSortBy(newSortBy);
    setSortDirection(newDirection);
  };

  const graphTarget = useRef<string | null>(null);
  const handleGraphSelectItem = React.useCallback((itemId: string) => {
    graphTarget.current = itemId;
    onScrollToTimelineItem?.(itemId);
    updateTimelineViewMode('timeline');
  }, [onScrollToTimelineItem, updateTimelineViewMode]);

  React.useLayoutEffect(() => {
    const viewport = timelineScrollRef.current;
    if (!viewport || timelineViewMode !== 'timeline' || !graphTarget.current || isLoading) return;
    const anchor = document.getElementById(`timeline-item-${graphTarget.current}`);
    const card = anchor?.querySelector<HTMLElement>('[data-timeline-card]');
    // Graph keeps placed nodes accessible even when the queue filter hides them.
    if (!card && filtering) {
      setFilters(EMPTY_FILTERS);
      return;
    }
    graphTarget.current = null;
    if (!card || !viewport.contains(card)) return;
    card.scrollIntoView({ block: card.offsetHeight > viewport.clientHeight ? 'start' : 'center', inline: 'nearest' });
    pointToItem(viewport, card);
  }, [timelineViewMode, filtering, isLoading]);

  const sortedTimelineItems = useMemo(() => {
    const timelineItems = getTimelineItems(entityDetail);
    if (timelineItems.length === 0) {
      return [];
    }

    const sorted = timelineItems
      .map((item, index) => ({ item, index }))
      .sort((a, b) => compareTimelineItems(a.item, b.item, sortBy, sortDirection) || a.index - b.index)
      .map(({ item }) => item);

    return sorted;
  }, [entityDetail, sortBy, sortDirection]);

  const stagedTaskItems = useMemo(() => (
    sortedTimelineItems.filter((item) => item.type === 'task' && getPICERLStage(item))
  ), [sortedTimelineItems]);

  const hasPICERLStages = entityType === 'case' && stagedTaskItems.length > 0;

  const filteredTasks = useMemo(() => stagedTaskItems.filter(matchesItem), [stagedTaskItems, matchesItem]);

  React.useEffect(() => {
    if (!hasPICERLStages && filters.stages.length) {
      setFilters(current => selectTaskStages(current, []));
    }
    if (!hasPICERLStages && timelineViewMode === 'swimlane') {
      setTimelineViewMode('timeline');
    }
  }, [hasPICERLStages, filters.stages.length, timelineViewMode]);

  const visibleLinkedEntityCollapseKeys = useMemo(() => {
    const keys = new Set<string>();

    const collectKeys = (items: TimelineItem[]) => {
      items.forEach((timelineItem) => {
        if (isLinkedEntityTimelineItem(timelineItem)) {
          const key = getLinkedEntityCollapseKey(timelineItem);
          if (key) {
            keys.add(key);
          }
        }

        const replies = getTimelineItems({ timeline_items: timelineItem.replies ?? null });
        if (replies.length > 0) {
          collectKeys(replies);
        }

        const sourceTimelineItems = getTimelineItems({
          timeline_items: (timelineItem as TimelineItem & { source_timeline_items?: Record<string, TimelineItem> | null }).source_timeline_items ?? null,
        });
        if (sourceTimelineItems.length > 0) {
          collectKeys(sourceTimelineItems);
        }
      });
    };

    collectKeys(sortedTimelineItems);
    return Array.from(keys);
  }, [sortedTimelineItems]);

  React.useEffect(() => {
    if (entityType !== 'case' || selectedEntityId === null) {
      defaultCollapsedCaseIdRef.current = null;
      return;
    }

    if (
      defaultCollapsedCaseIdRef.current === selectedEntityId ||
      visibleLinkedEntityCollapseKeys.length === 0
    ) {
      return;
    }

    defaultCollapsedCaseIdRef.current = selectedEntityId;
    updateLinkedEntityCollapseState((current) => {
      const next = { ...current };
      visibleLinkedEntityCollapseKeys.forEach((key) => {
        next[key] ??= true;
      });
      return next;
    });
  }, [entityType, selectedEntityId, updateLinkedEntityCollapseState, visibleLinkedEntityCollapseKeys]);

  const replyParent = activeReplyParentId
    ? sortedTimelineItems.find(item => item.id === activeReplyParentId)
    : undefined;

  React.useEffect(() => {
    if (activeReplyParentId && (!replyParent || timelineViewMode !== 'timeline' || !isEditable)) setReply(null);
  }, [activeReplyParentId, replyParent, timelineViewMode, isEditable, setReply]);

  function handleReply(itemId: string) {
    const root = sortedTimelineItems.find(item => item.id === itemId || findTimelineItem(item.replies, itemId));
    if (!root?.id) return;
    const parentId = root.id;
    const trigger = document.activeElement;
    if (trigger instanceof HTMLElement) {
      const menuTriggerId = trigger.closest('[role="menu"]')?.getAttribute('aria-labelledby');
      replyTrigger.current = menuTriggerId ? document.getElementById(menuTriggerId) : trigger;
    }
    setReply(current => ({
      parentId,
      text: current?.parentId === parentId && !current.submitting ? current.text : '',
      focusRequest: (current?.focusRequest ?? 0) + 1,
    }));
  }

  // Delete confirmation state
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);
  const suppressGlobalSlashFocus = isOverlayOpen || !!deleteItemId;
  const handleInternalDelete = (id: string) => setDeleteItemId(id);
  const handleCancelDelete = () => setDeleteItemId(null);
  const handleConfirmDelete = () => {
    if (deleteItemId) onDeleteItem?.(deleteItemId);
    setDeleteItemId(null);
  };

  const deleteChildCount = useMemo(() => {
    if (!deleteItemId) return 0;
    const countDescendants = (item: TimelineItem): number => {
      let c = 0;
      const replies = getTimelineItems({ timeline_items: item.replies ?? null });
      for (const reply of replies) {
        c += 1 + countDescendants(reply);
      }
      return c;
    };

    const item = findTimelineItem(sortedTimelineItems, deleteItemId);
    return item ? countDescendants(item) : 0;
  }, [sortedTimelineItems, deleteItemId]);

  // Check if entity is closed (API returns UPPERCASE status values)
  const isEntityClosed = entityDetail?.status && (
    entityDetail.status === 'CLOSED' ||
    [
      'CLOSED_TP',
      'CLOSED_BP',
      'CLOSED_FP',
      'CLOSED_UNRESOLVED',
      'CLOSED_DUPLICATE',
    ].includes(entityDetail.status)
  );

  // If no entity selected, show placeholder
  if (!selectedEntityId) {
    return <TimelinePlaceholder />;
  }

  // Determine available item types based on entity type
  // Alerts: no task items allowed (they are created via case)
  // Cases: all item types including task items
  // Tasks: all item types EXCEPT task (tasks cannot be nested)
  const availableItemTypes: TimelineItemType[] = entityType === 'alert'
    ? [
      'note',
      'attachment',
      'link',
      'observable',
      'system',
      'actor',
      'email',
      'network_traffic',
      'process',
      'process_tree',
      'ai_agent',
      'registry_change',
      'ttp',
    ]
    : entityType === 'task'
      ? [
        'note',
        'attachment',
        'link',
        'observable',
        'system',
        'actor',
        'email',
        'network_traffic',
        'process',
        'process_tree',
        'ai_agent',
        'registry_change',
        'ttp',
        'forensic_artifact',
      ]
      : [
        'note',
        'attachment',
        'link',
        'case_runbook',
        'task',
        'observable',
        'system',
        'actor',
        'email',
        'network_traffic',
        'process',
        'process_tree',
        'ai_agent',
        'registry_change',
        'ttp',
        'forensic_artifact',
      ];

  const canCompose = isEditable && onQuickTerminalSubmit && onSlashCommand && onAddNote && onMenuItemSelect;
  const replyEditor = reply && !reply.submitting && replyParent && canCompose ? {
    parentId: reply.parentId,
    content: <InlineReplyTerminal
      key={reply.parentId}
      parentLabel={getTimelineItemLabel(replyParent.type || 'note')}
      focusRequest={reply.focusRequest}
      onCancel={closeReply}
      entityId={selectedEntityId}
      entityType={entityType}
      parentItemId={reply.parentId}
      inputValue={reply.text}
      onInputChange={text => setReply(current => current === reply ? { ...current, text } : current)}
      onSubmitNote={async (text, parentId) => {
        // Remove the editor before the optimistic reply becomes the last item in the thread.
        const pending = { ...reply, submitting: true };
        setReply(pending);
        try {
          await onQuickTerminalSubmit(text, parentId);
          setReply(current => current === pending ? null : current);
        } catch (error) {
          setReply(current => current === pending ? reply : current);
          throw error;
        }
      }}
      onSlashCommand={onSlashCommand}
      onAddNote={onAddNote}
      onMenuItemSelect={onMenuItemSelect}
      disabled={isEntityClosed}
      isSubmitting={isSubmittingNote}
      suppressGlobalSlashFocus={suppressGlobalSlashFocus}
    />,
  } : undefined;

  const isGraphView = supportsGraphView && timelineViewMode === 'graph';
  const loadingDetail = isLoading && !entityDetail;
  const footerClassName = cn(
    "w-full items-start gap-4 p-6 mobile:p-2",
    !isGraphView && "border-t border-solid border-neutral-border",
  );

  return (
    <div className="flex h-full w-full flex-col items-start">
      {/* Entity Header */}
      <div
        className={cn(
          "flex w-full flex-col items-start border-b border-solid",
          isCompactHeader ? "p-4" : "p-6",
          !isCompactHeader && "min-h-[150px]",
          isDarkTheme ? "border-brand-primary" : "border-neutral-1000",
        )}
      >
        <EntityHeader
          isLoading={loadingDetail}
          entityType={entityType}
          mode={mode}
          createdDate={entityDetail?.created_at ? `Created: ${new Date(entityDetail.created_at).toLocaleString()}` : ''}
          updatedDate={entityDetail?.updated_at ? `Updated: ${new Date(entityDetail.updated_at).toLocaleString()}` : ''}
          id={entityDetail?.human_id || ''}
          description={entityDetail?.title || `Select a ${entityType}`}
          status={entityDetail?.status}
          assignee={entityDetail?.assignee || null}
          priority={entityDetail?.priority || null}
          caseId={entityType === 'alert' || entityType === 'task' ? (entityDetail as any)?.case_id : null}
          currentUser={currentUser}
          users={users}
          isLoadingUsers={usersLoading}
          isUpdating={isUpdating}
          presenceViewers={presenceViewers}
          onAssignToMe={onAssignToMe}
          onAssignToUser={onAssignToUser}
          onUnassign={onUnassign}
          onCloseAlert={onCloseEntity}
          onCloseCaseWithDetails={onCloseCaseWithDetails}
          onReopenAlert={onReopenEntity}
          onLinkToCase={onLinkToCase}
          onUnlinkFromCase={onUnlinkFromCase}
          onPrimaryAction={onOpenEntity}
          triageRecommendation={entityType === 'alert' ? (entityDetail as AlertRead)?.triage_recommendation : null}
          onAcceptTriageRecommendation={onAcceptTriageRecommendation}
          onRejectTriageRecommendation={onRejectTriageRecommendation}
          isAcceptingRecommendation={isAcceptingRecommendation}
          isRejectingRecommendation={isRejectingRecommendation}
          onEdit={onEditEntity}
          showTimelineViewToggle={supportsGraphView}
          timelineViewMode={timelineViewMode}
          onTimelineViewModeChange={updateTimelineViewMode}
          graphViewDisabled={getTimelineItems(entityDetail).length === 0}
          swimlaneViewDisabled={!hasPICERLStages}
          linkedCaseAlerts={linkedCaseAlerts}
          linkedTaskCount={linkedTaskCount}
          caseTags={caseTags}
          customLinks={headerLinks}
          timelineFilter={{
            items: sortedTimelineItems,
            filters,
            onChange: setFilters,
            sortBy,
            sortDirection,
            onSortChange: handleSortChange,
            showStages: hasPICERLStages,
            detail: timelineViewMode === 'timeline' ? detail : undefined,
            onDetailChange: changeTimelineDetail,
            disabled: sortedTimelineItems.length === 0,
            suppressShortcut: suppressGlobalSlashFocus,
          }}
          showBackButton={!!onBackToList}
          onBackClick={onBackToList}
          scrollContainerRef={timelineScrollRef}
        />
      </div>


      {/* Timeline Items */}
      <div className={timelineViewMode === 'timeline' ? 'relative flex min-h-0 w-full flex-1 [container:timeline-list/inline-size]' : 'contents'}>
      <div
        ref={timelineScrollRef}
        aria-label={`${entityType} timeline content`}
        className={cn(
          'flex w-full grow shrink-0 basis-0 flex-col items-start',
          timelineViewMode === 'timeline' && 'min-w-0 has-[[data-item-navigator]]:pl-4 mobile:has-[[data-item-navigator]]:pl-7',
          timelineViewMode === 'graph'
            ? 'min-h-0 overflow-hidden p-0'
            : timelineViewMode === 'swimlane'
              // Switching to rows may remove the scrollbar. A stable width keeps
              // that change from invalidating the compact height measurement.
              ? 'min-h-0 overflow-auto p-0 [scrollbar-gutter:stable]'
            : 'overflow-auto p-0'
        )}
      >
        {loadingDetail ? (
          <TimelineSkeleton entityType={entityType} detail={timelineViewMode === 'timeline' ? detail : 'compact'} />
        ) : error ? (
          <div className="flex w-full h-full items-center justify-center">
            <span className="text-body font-body text-error-color">Error loading {entityType} details</span>
          </div>
        ) : entityDetail ? (
          isGraphView ? (
            <TimelineGraphView
              canEnrich={isEditable}
              items={sortedTimelineItems}
              matchesItem={matchesItem}
              searching={!!filters.query.trim()}
              entityId={selectedEntityId}
              entityType={entityType as 'case' | 'task'}
              sortBy={sortBy}
              onSelectItem={handleGraphSelectItem}
              onFlagItem={isEditable ? onFlagItem : undefined}
              onHighlightItem={isEditable ? onHighlightItem : undefined}
              onEditItem={isEditable ? onEditItem : undefined}
              onDeleteItem={isEditable ? handleInternalDelete : undefined}
            />
          ) : (
            <>
              {(() => {
                const timelineItems = getTimelineItems(entityDetail);
                const hasTimelineItems = timelineItems.length > 0;
                const alert = entityType === 'alert' ? entityDetail as AlertReadWithCase : null;
                const requestTriage = isTriageEnabled && !isEntityClosed && canRequestTriage ? onRequestTriage : undefined;
                const density = timelineViewMode === 'timeline' ? detail : 'compact';
                const metadataDensity = metadataExpanded ? 'full' : density;
                const toggleLabel = `${metadataExpanded ? 'Collapse' : 'Expand'} ${entityType} details`;
                const standalonePanelClassName = cn(
                  "mt-0 rounded-md border px-4 py-3",
                  isDarkTheme ? "bg-neutral-0" : "bg-neutral-50",
                );
                const triage = alert && (alert.triage_recommendation || requestTriage) ? (
                  <TriageRecommendationCard
                    density={metadataDensity}
                    recommendation={alert.triage_recommendation}
                    className={alertDetailLayout.triage === "embed" ? undefined : standalonePanelClassName}
                    onRequest={requestTriage}
                    onAccept={onAcceptTriageRecommendation || (() => { })}
                    onReject={onRejectTriageRecommendation || (() => { })}
                    onRetry={canReviewTriage ? onRetryTriage : undefined}
                    onRerun={canReviewTriage && isTriageEnabled ? onRerunTriage : undefined}
                    hasCurrentContext={Boolean(alert.context?.total_count)}
                    onNavigateToCase={onNavigateToCase}
                    isAccepting={isAcceptingRecommendation}
                    isRejecting={isRejectingRecommendation}
                    acceptError={acceptRecommendationError}
                    isRetrying={isEnqueuingTriage}
                    canReview={canReviewTriage}
                  />
                ) : null;
                const context = alert?.context?.items?.length ? (
                  <ContextCard
                    context={alert.context}
                    className={alertDetailLayout.context === "embed" ? undefined : standalonePanelClassName}
                  />
                ) : null;

                return (
                  <div className={cn(
                    "flex w-full flex-col items-start",
                    timelineViewMode === 'swimlane' && "h-full min-h-0",
                  )}>
                    {((triage && alertDetailLayout.triage === "before") || (context && alertDetailLayout.context === "before")) && (
                      <div className="flex w-full flex-col gap-6 px-6 pt-6 mobile:gap-2 mobile:px-2 mobile:pt-2">
                        {alertDetailLayout.triage === "before" && triage}
                        {alertDetailLayout.context === "before" && context}
                      </div>
                    )}
                    <div className="w-full min-w-0 px-6 pt-6 mobile:px-2 mobile:pt-2">
                      <EntityMetadataCard
                        key={detailKey}
                        className={timelineViewMode === 'timeline' && metadataDensity !== 'full'
                          ? "bg-neutral-500/5 py-3"
                          : undefined}
                        density={metadataDensity}
                        variant={metadataDensity === 'full' ? 'detail' : 'compact'}
                        entity={entityDetail}
                        entityType={entityType}
                        onUpdateTags={onUpdateTags}
                        headerAction={density !== 'full' && (
                          <IconButton
                            className="h-7 w-7 shrink-0"
                            size="small"
                            variant="neutral-tertiary"
                            aria-expanded={metadataExpanded}
                            aria-label={toggleLabel}
                            title={toggleLabel}
                            icon={metadataExpanded ? <ChevronUp /> : <ChevronDown />}
                            onClick={() => setMetadataExpanded(value => !value)}
                          />
                        )}
                        beforeDescription={(
                          <>
                            {alertDetailLayout.triage === "embed" && triage}
                            {alertDetailLayout.context === "embed" && context}
                          </>
                        )}
                      />
                    </div>
                    {((triage && alertDetailLayout.triage === "after") || (context && alertDetailLayout.context === "after")) && (
                      <div className="flex w-full flex-col gap-6 px-6 pt-6 mobile:gap-2 mobile:px-2 mobile:pt-2">
                        {alertDetailLayout.triage === "after" && triage}
                        {alertDetailLayout.context === "after" && context}
                      </div>
                    )}

                    {/* Timeline Items */}
                    <div className={cn(
                      "flex w-full flex-col items-start p-6 mobile:p-2",
                      timelineViewMode === 'swimlane' && "min-h-px flex-1 p-0",
                    )}>
                      {timelineViewMode === 'swimlane' && hasPICERLStages ? (
                        filtering && filteredTasks.length === 0 && !filters.stages.length ? (
                          <div role="status" className="w-full px-6 py-4 text-center text-body text-subtext-color">
                            {filters.types.length > 0 && !filters.types.includes('task') ? 'Swimlane shows staged tasks only.' : 'No staged tasks match the search.'}
                          </div>
                        ) : <PICERLSwimlaneView
                          stagedItems={filteredTasks}
                          selectedStages={filters.stages}
                          query={filters.query.trim()}
                          onSelectStage={stages => setFilters(selectTaskStages(filters, stages))}
                          entityId={selectedEntityId}
                          entityType={entityType as 'case' | 'task'}
                          sortBy={sortBy}
                          onOpenTask={isEditable ? onEditLinkedTask : undefined}
                        />
                      ) : hasTimelineItems ? (
                        <TimelineEntries
                          key={`${detailKey}:${detail}`}
                          scrollRef={timelineScrollRef}
                          items={sortedTimelineItems}
                          matchesItem={filtering ? matchesItem : undefined}
                          entityId={selectedEntityId}
                          entityType={entityType}
                          sortBy={sortBy}
                          detail={detail}
                          editable={isEditable}
                          replyEditor={replyEditor}
                          linkedEntityCollapseState={linkedEntityCollapseState}
                          onLinkedEntityCollapseChange={handleLinkedEntityCollapseChange}
                          onReply={canCompose && !isEntityClosed ? handleReply : undefined}
                          onFlag={isEditable ? onFlagItem : undefined}
                          onHighlight={isEditable ? onHighlightItem : undefined}
                          onEdit={isEditable ? onEditItem : undefined}
                          onEditLinkedTask={isEditable ? onEditLinkedTask : undefined}
                          onDelete={isEditable ? handleInternalDelete : undefined}
                        />
                      ) : (
                        <div className="flex w-full h-full items-center justify-center pt-4">
                          <span className="text-body font-body text-subtext-color">
                            No timeline items yet
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </>
          )
        ) : (
          <div className="flex w-full h-full items-center justify-center">
            <span className="text-body font-body text-subtext-color">No {entityType} data available</span>
          </div>
        )}
      </div>
      </div>

      {/* Open Entity Button for Read-Only Mode (Case/Task Preview) */}
      {isReadOnly && (entityType === 'case' || entityType === 'task') && onOpenEntity && (
        <div className={cn("flex", footerClassName)}>
          <Button
            className="w-full"
            variant="brand-primary"
            size="large"
            onClick={onOpenEntity}
            disabled={loadingDetail}
            iconRight={<ArrowRight />}
          >
            {entityType === 'task' ? 'Open Task' : 'Open Case'}
          </Button>
        </div>
      )}

      {/* Quick Terminal for rapid note-taking (hide when in reply mode) */}
      {canCompose && (
        <div hidden={!!reply} className={cn(!reply && "flex", footerClassName)}>
          <QuickTerminal
            key={detailKey}
            entityId={selectedEntityId}
            entityType={entityType}
            availableItemTypes={availableItemTypes}
            onSlashCommand={onSlashCommand}
            onSubmitNote={onQuickTerminalSubmit}
            onAddNote={onAddNote}
            onMenuItemSelect={onMenuItemSelect}
            disabled={loadingDetail || isEntityClosed}
            isSubmitting={isSubmittingNote}
            showAiChatButton={showAiChatButton}
            onAiChatClick={onAiChatClick}
            enableGlobalSlashFocus={!reply}
            suppressGlobalSlashFocus={suppressGlobalSlashFocus}
            onPasteFiles={onPasteFiles}
            variant={timelineViewMode === 'swimlane' && entityType === 'case' ? 'task-create' : 'default'}
          />
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteItemId} onOpenChange={(open) => !open && handleCancelDelete()}>
        <Dialog.Content>
          <div className="flex w-full flex-col items-start gap-4 p-6">
            <div className="flex w-full flex-col items-start gap-2">
              <span className="text-heading-3 font-heading-3 text-default-font">
                Delete Timeline Item
                {deleteChildCount > 0 && ` and ${deleteChildCount} Child${deleteChildCount !== 1 ? 'ren' : ''}`}
              </span>
              <span className="text-body font-body text-subtext-color">
                Are you sure you want to delete this timeline item
                {deleteChildCount > 0 && ` and its ${deleteChildCount} descendant${deleteChildCount !== 1 ? 's' : ''}`}?
                This action cannot be undone.
              </span>
            </div>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                variant="neutral-secondary"
                size="medium"
                onClick={handleCancelDelete}
              >
                Cancel
              </Button>
              <Button
                variant="destructive-primary"
                size="medium"
                onClick={handleConfirmDelete}
              >
                Delete
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog>
    </div>
  );
}

export default UnifiedTimeline;
