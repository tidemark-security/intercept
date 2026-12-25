import { Priority } from '@/components/misc/Priority';
import { State } from '@/components/misc/State';
import { taskStatusToUIState, alertStatusToUIState, caseStatusToUIState, priorityToUIPriority } from '@/utils/statusHelpers';
import { DeletedTimelineItem, getDeletedItemAction } from './DeletedTimelineItem';
import { getTimelineThread, readTimelineDetail, storeTimelineDetail, timelineItemAuthor, type TimelineThreadEntry } from './timelineDetail';
import { TimelineThreadGuide } from './TimelineThreadGuide';
import threadStyles from './TimelineThreadGuide.module.css';
import React from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '@/contexts/ThemeContext';
import { CompactCard, type RenderCompact } from './compact/CompactCard';
import { CompactSummary, EntitySummary } from './compact/CompactSummary';
import { ActivityAttribution, ActivityItem } from '@/components/data-display/ActivityItem';
import { TimelineCard } from './TimelineCard';
import { TimelineItemActions } from './TimelineItemActions';
import { convertTaskNumericToHumanId } from '@/utils/humanIdHelpers';
import { Badge } from '@/components/data-display/Badge';
import { AlertCardContent } from '@/components/timeline/AlertCardContent';
import { TaskCardContent } from '@/components/timeline/TaskCardContent';
import { CaseCardContent } from '@/components/timeline/CaseCardContent';
import { AIAgentSessionCard } from './AIAgentSessionCard';
import { AIAgentActivityCard } from '@/components/timeline/AIAgentActivityCard';
import { TimelineDescriptionBlock } from '@/components/timeline/TimelineDescriptionBlock';
import { GoogleWorkspaceEnrichmentBlock } from '@/components/timeline/GoogleWorkspaceEnrichmentBlock';
import { MaxMindEnrichmentBlock } from '@/components/timeline/MaxMindEnrichmentBlock';
import { ServiceNowEnrichmentBlock } from '@/components/timeline/ServiceNowEnrichmentBlock';
import { CrossCaseObservableEnrichmentBlock } from '@/components/timeline/CrossCaseObservableEnrichmentBlock';
import {
  getLinkedEntityCollapseKey,
  type LinkedEntityCollapseState,
} from '@/components/timeline/linkedEntityCollapse';
import { createTimelineCard, hasHandler } from '@/components/timeline/TimelineCardFactory';
import type { TimelineItem } from '@/types/timeline';
import type { AlertRead } from '@/types/generated/models/AlertRead';
import type { AlertStatus } from '@/types/generated/models/AlertStatus';
import type { TaskRead } from '@/types/generated/models/TaskRead';
import type { TaskStatus } from '@/types/generated/models/TaskStatus';
import type { TimelineActivityKind } from '@/types/generated/models/TimelineActivityKind';
import type { CaseRead } from '@/types/generated/models/CaseRead';
import type { CaseStatus } from '@/types/generated/models/CaseStatus';
import {
  getTimelineItemIcon,
  getTimelineItemAction,
  getTimelineItemLabel,
} from '@/utils/timelineMapping';
import { isAIAgentSessionItem, isAIAgentItem, isAlertItem, isDeletedItem, isNoteItem, isTaskItem } from '@/types/timeline';
import type { CaseItem } from '@/types/generated/models/CaseItem';
import { convertNumericToAlertId, convertNumericToHumanId } from '@/utils/caseHelpers';
import { useEnqueueItemEnrichment } from '@/hooks/useEnqueueItemEnrichment';
import { cn } from '@/utils/cn';

import { IconButton } from '@/components/buttons/IconButton';

import {
  ArrowRight, ArrowRightLeft, Bot, CircleCheck, ClipboardCheck, CopyX, Link2, ListChecks,
  LoaderCircle, LockKeyhole, RefreshCw,
  UserRound, ZoomIn, ZoomOut, type LucideIcon,
} from 'lucide-react';
import { Tooltip } from '@/components/overlays/Tooltip';
import {
  isTimelineItemEnrichmentActive,
  isTimelineItemEnrichable,
  isTimelineItemEnrichmentFailed,
} from './timelineUtils';

/**
 * Type guard for CaseItem
 */
function isCaseItem(item: TimelineItem): item is TimelineItem & CaseItem {
  return item.type === 'case';
}

function itemAction(item: TimelineItem) {
  if (isDeletedItem(item)) return getDeletedItemAction(item);
  if (getNoteActivity(item)) return undefined;
  const type = item.type || 'note';
  return `${getTimelineItemAction(type)} ${getTimelineItemLabel(type)}`;
}

function linkedIdentifier(item: TimelineItem) {
  if (!isAlertItem(item) && !isCaseItem(item) && !isTaskItem(item)) return '';
  return isAlertItem(item)
    ? item.alert_id ? convertNumericToAlertId(item.alert_id) : 'Alert'
    : isCaseItem(item)
      ? convertNumericToHumanId(item.case_id)
      : item.task_human_id || (item.task_id ? convertTaskNumericToHumanId(item.task_id) : 'Task');
}

function itemTimestamp(item: TimelineItem, sortBy?: 'created_at' | 'timestamp') {
  if (isDeletedItem(item)) {
    return sortBy === 'created_at' ? item.original_created_at || getDeletedItemTimestamp(item) : getDeletedItemTimestamp(item);
  }
  return sortBy === 'created_at' ? item.created_at : item.timestamp || item.created_at;
}

function ExpandableCompactItem({ storageKey, children }: {
  storageKey: string;
  children: (variant: 'compact' | 'full', toggle: React.ReactNode) => React.ReactNode;
}) {
  const [variant, setVariant] = React.useState(() => readTimelineDetail(storageKey, ['compact', 'full'], 'compact'));
  const expanded = variant === 'full';
  const label = expanded ? 'Collapse item details' : 'Expand item details';
  return children(variant, <IconButton
    size="small" variant="neutral-tertiary" aria-label={label} title={label} aria-expanded={expanded}
    icon={expanded ? <ZoomOut /> : <ZoomIn />}
    onClick={() => {
      const next = expanded ? 'compact' : 'full';
      setVariant(next);
      storeTimelineDetail(storageKey, next);
    }}
  />);
}

/**
 * Get the detail page href for linkable timeline items (alert, case, task).
 * Returns null for items that don't have detail pages.
 */
function getItemDetailHref(item: TimelineItem): string | null {
  if (isAlertItem(item) && item.alert_id) {
    return `/alerts/${convertNumericToAlertId(item.alert_id)}`;
  }
  if (isCaseItem(item) && item.case_id) {
    return `/cases/${convertNumericToHumanId(item.case_id)}`;
  }
  if (isTaskItem(item)) {
    // TaskItem has task_human_id directly
    const taskItem = item;
    if (taskItem.task_human_id || taskItem.task_id) {
      return `/tasks/${taskItem.task_human_id || convertTaskNumericToHumanId(taskItem.task_id!)}`;
    }
  }
  return null;
}

function hasText(value: string | null | undefined): value is string {
  return !!value && value.trim().length > 0;
}

function getTimelineTags(item: TimelineItem): string[] {
  const tags = (item as TimelineItem & { tags?: string[] | null }).tags;

  return Array.isArray(tags) ? tags : [];
}

function getLinkedEntityTags(item: TimelineItem): string[] {
  const tags = (item as TimelineItem & { entity_tags?: string[] | null }).entity_tags;

  return Array.isArray(tags) ? tags : [];
}

function mergeTags(...tagGroups: string[][]): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  for (const tagGroup of tagGroups) {
    for (const rawTag of tagGroup) {
      const tag = rawTag.trim();
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) {
        continue;
      }
      seen.add(key);
      merged.push(tag);
    }
  }

  return merged;
}

const NOTE_ACTIVITIES: Record<TimelineActivityKind, { label: string; icon: LucideIcon }> = {
  status_changed: { label: 'Status changed', icon: ArrowRightLeft },
  closed_as_duplicate: { label: 'Closed as duplicate', icon: CopyX },
  assignee_changed: { label: 'Assignee changed', icon: UserRound },
  linked_to_case: { label: 'Linked to case', icon: Link2 },
  alert_resolved: { label: 'Alert resolved', icon: CircleCheck },
  closed_with_case: { label: 'Closed with case', icon: LockKeyhole },
  runbook_applied: { label: 'Runbook applied', icon: ListChecks },
  recommendation_applied: { label: 'Recommendation applied', icon: ClipboardCheck },
  automation_started: { label: 'Automation started', icon: Bot },
  automation_completed: { label: 'Automation completed', icon: Bot },
  automation_failed: { label: 'Automation failed', icon: Bot },
};

function getNoteActivity(item: TimelineItem) {
  const kind = isNoteItem(item) ? item.activity_kind : null;
  if (kind && Object.prototype.hasOwnProperty.call(NOTE_ACTIVITIES, kind)) {
    return NOTE_ACTIVITIES[kind];
  }
}

function getLinkedEntityDescription(item: TimelineItem): string | undefined {
  const entityDescription = (item as TimelineItem & { entity_description?: string | null }).entity_description;

  return hasText(entityDescription) ? entityDescription : undefined;
}

function withEnrichmentBlocks(
  item: TimelineItem,
  bodyChildren: React.ReactNode,
  footerChildren?: React.ReactNode
): React.ReactNode {
  return (
    <>
      {bodyChildren}
      <CrossCaseObservableEnrichmentBlock item={item} />
      <GoogleWorkspaceEnrichmentBlock item={item} />
      <MaxMindEnrichmentBlock item={item} />
      <ServiceNowEnrichmentBlock item={item} />
      {footerChildren}
    </>
  );
}

function isLinkedTimelineType(type: TimelineItem['type'] | undefined): boolean {
  return type === 'alert' || type === 'case' || type === 'task';
}

function getDeletedItemTimestamp(item: TimelineItem): string | null {
  if (!isDeletedItem(item)) {
    return null;
  }

  return item.original_timestamp || item.original_created_at || item.deleted_at || null;
}

function normalizeTaskStatus(status: unknown): TaskStatus {
  return status === 'IN_PROGRESS' || status === 'DONE' ? status : 'TODO';
}

function clearCardLines(
  cardConfig: ReturnType<typeof createTimelineCard>,
  options: { clearCharacterFlags?: boolean } = {}
) {
  cardConfig.line1 = undefined;
  cardConfig.line1Icon = undefined;
  cardConfig.line2 = undefined;
  cardConfig.line2Icon = undefined;
  cardConfig.line3 = undefined;
  cardConfig.line3Icon = undefined;
  cardConfig.line4 = undefined;
  cardConfig.line4Icon = undefined;

  if (options.clearCharacterFlags) {
    cardConfig.characterFlags = undefined;
  }
}

function buildEntityTitle(
  identifier: string,
  title: string | null | undefined,
  isDarkTheme: boolean
): React.ReactNode {
  return (
    <div className="flex flex-col gap-0.5">
      <span>{identifier}</span>
      {title && (
        <span className={isDarkTheme ? 'text-body font-body text-brand-primary' : 'text-body font-body text-black'}>
          {title}
        </span>
      )}
    </div>
  );
}

function getSourceEntityDisplayLabel(item: TimelineItem): 'Alert' | 'Task' | 'Case' {
  if (isAlertItem(item)) {
    return 'Alert';
  }
  if (isTaskItem(item)) {
    return 'Task';
  }
  return 'Case';
}

function getLinkedEntityUpdatedAt(item: TimelineItem): string | null {
  return (item as TimelineItem & { updated_at?: string | null }).updated_at || item.created_at || null;
}

function getLinkedTaskData(item: TimelineItem): TaskRead | null {
  if (!isTaskItem(item)) return null;

  const task = item as typeof item & { case_id?: number | null; source_timeline_items?: TaskRead['timeline_items'] };
  return {
    id: item.task_id || 0,
    human_id: item.task_human_id || '',
    title: item.title || item.task_human_id || 'Task',
    description: getLinkedEntityDescription(item) ?? item.description ?? null,
    priority: item.priority ?? undefined,
    status: normalizeTaskStatus(item.status),
    created_at: item.created_at || '',
    updated_at: getLinkedEntityUpdatedAt(item) || '',
    assignee: item.assignee ?? null,
    due_date: item.due_date ?? null,
    created_by: item.created_by || 'System',
    case_id: task.case_id ?? null,
    linked_at: null,
    timeline_items: task.source_timeline_items ?? null,
    tags: getTimelineTags(item),
    picerl_stage: item.picerl_stage ?? null,
    source_runbook: item.source_runbook ?? null,
  };
}

function renderRefreshEnrichmentAction(
  timelineItem: TimelineItem,
  options: {
    enabled: boolean;
    isActive: boolean;
    isPending: boolean;
    pendingItemId?: string;
    onEnqueue: (itemId: string) => void;
  },
): React.ReactNode {
  if (!options.enabled || !timelineItem.id) {
    return null;
  }

  const isFailedEnrichment = isTimelineItemEnrichmentFailed(timelineItem);
  const isLoading = options.isActive || (options.isPending && options.pendingItemId === timelineItem.id);

  return (
    <div className="ml-auto flex items-center gap-2">
      {isFailedEnrichment ? <Badge variant="error">Enrichment Failed</Badge> : null}
      <Tooltip.Provider>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <IconButton
              
              size="small"
              onClick={(event) => {
                event.stopPropagation();
                options.onEnqueue(timelineItem.id!);
              }}
              loading={isLoading}
              disabled={isLoading}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              aria-label={isFailedEnrichment ? 'Retry enrichment' : 'Refresh enrichment'}
            />
          </Tooltip.Trigger>
          <Tooltip.Content side="bottom" align="center" sideOffset={8}>
            {isFailedEnrichment ? 'Retry enrichment' : 'Refresh enrichment'}
          </Tooltip.Content>
        </Tooltip.Root>
      </Tooltip.Provider>
    </div>
  );
}

/**
 * Props for TimelineItemRenderer component
 */
export interface TimelineItemRendererProps {
  /** Timeline item to render (primary item when multiple items are grouped) */
  item: TimelineItem;
  
  /** All items in this group (for collapsed/grouped rendering). If provided, multiple cards will be rendered. */
  items?: TimelineItem[];
  
  /** Index of this item in the parent array */
  index: number;
  
  /** Total number of items in the parent array */
  total: number;
  
  /** Current nesting depth (0 = top level, 1+ = nested replies) */
  depth?: number;
  
  /** Entity ID (alert ID, case ID, or task ID) for card context */
  entityId: number | null;
  
  /** Entity type (alert, case, or task) for card context */
  entityType?: 'alert' | 'case' | 'task';
  
  // Interaction handlers
  
  /** Handler for flagging/unflagging a timeline item */
  onFlag?: (itemId: string) => void;
  
  /** Handler for highlighting/unhighlighting a timeline item */
  onHighlight?: (itemId: string) => void;
  
  /** Handler for editing a timeline item */
  onEdit?: (itemId: string) => void;

  /** Handler for editing a linked task shown on a parent case timeline */
  onEditLinkedTask?: (task: TaskRead) => void;
  
  /** Handler for deleting a timeline item */
  onDelete?: (itemId: string) => void;
  
  /** Handler for batch deleting multiple timeline items (used for grouped items) */
  onDeleteBatch?: (itemIds: string[]) => void;
  
  /** Handler for replying to a timeline item */
  onReply?: (itemId: string) => void;
  replyEditor?: { parentId: string; content: React.ReactNode };
  /** An expanded table row gets its thread position from the table. */
  replyOnThread?: boolean;
  
  /** Sort field to determine which timestamp to display */
  sortBy?: 'created_at' | 'timestamp';

  /** Hide timeline rail/icon chrome for compact embedded previews. */
  compactPreview?: boolean;

  /** Suppress nested reply rendering for embedded previews that only show the selected item. */
  hideReplies?: boolean;

  /** Render a dense tray/list item instead of the full timeline activity layout. */
  variant: 'full' | 'compact';

  /** Render just the card body for a table detail panel. */
  bodyOnly?: boolean;

  /** Persisted collapse state for linked alert/case/task cards. */
  linkedEntityCollapseState?: LinkedEntityCollapseState;

  /** Persist collapse changes for a linked alert/case/task card. */
  onLinkedEntityCollapseChange?: (collapseKey: string, isCollapsed: boolean) => void;
}

/**
 * TimelineItemRenderer - Renders a single timeline item with recursive reply support
 * 
 * This component encapsulates the complex logic of rendering timeline items:
 * - Determines appropriate icon, action, timestamp based on item type
 * - Renders all item descriptions as markdown (consistent with notes)
 * - For non-note items, displays cards below the markdown description
 * - Supports grouped items: when multiple items share timestamp/description, renders multiple cards
 * - Recursively renders nested replies
 * - Handles read-only vs editable states
 * - Manages reply enablement (only on top-level notes and last reply)
 * 
 * Extracted from AlertTimeline.tsx as the authoritative implementation.
 * 
 * @example
 * ```tsx
 * // Single item rendering
 * {timelineItems.map((item, index) => (
 *   <TimelineItemRenderer
 *     key={item.id}
 *     item={item}
 *     index={index}
 *     total={timelineItems.length}
 *     entityId={alertId}
 *     onFlag={handleFlagItem}
 *     onHighlight={handleHighlightItem}
 *     onEdit={handleEditItem}
 *     onDelete={handleDeleteItem}
 *   />
 * ))}
 * 
 * // Grouped items rendering
 * {groupedItems.map((group, index) => (
 *   <TimelineItemRenderer
 *     key={group.item.id}
 *     item={group.item}
 *     items={group.items}
 *     index={group.index}
 *     total={timelineItems.length}
 *     entityId={alertId}
 *   />
 * ))}
 * ```
 */
export function TimelineItemRenderer({
  item,
  items,
  index,
  total,
  entityId,
  entityType,
  onFlag,
  onHighlight,
  onEdit,
  onEditLinkedTask,
  onDelete,
  onDeleteBatch,
  onReply,
  replyEditor,
  replyOnThread = false,
  sortBy = 'created_at',
  compactPreview = false,
  hideReplies = false,
  variant: rendererVariant,
  bodyOnly = false,
  linkedEntityCollapseState = {},
  onLinkedEntityCollapseChange,
}: TimelineItemRendererProps) {
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === 'dark';

  const isCompact = rendererVariant === 'compact';
  const standaloneCompact = isCompact && !compactPreview && !bodyOnly;
  const activity = getNoteActivity(item);
  const ActivityIcon = activity?.icon ?? getTimelineItemIcon(isDeletedItem(item) ? item.original_type : item.type || 'note');
  const action = itemAction(item);
  const username = timelineItemAuthor(item);

  // Use items prop if provided (grouped items), otherwise single item
  const itemsToRender = items && items.length > 1 ? items : [item];
  const isGrouped = itemsToRender.length > 1;
  const enqueueItemEnrichment = useEnqueueItemEnrichment(
    entityType ?? 'alert',
    entityId,
  );

  const renderOpenEntityAction = (href: string, label: string): React.ReactNode => (
    <div className="ml-auto flex items-center gap-2">
      <Link
        to={href}
        className={cn(
          "group/3b777358 flex h-6 w-auto cursor-pointer flex-row flex-nowrap items-center justify-center gap-1 rounded-md border-none bg-transparent px-2 py-0 hover:bg-neutral-100 active:bg-neutral-50",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        )}
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="whitespace-nowrap text-caption-bold font-caption-bold text-neutral-900">
          {label}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-neutral-900" />
      </Link>
    </div>
  );

  const renderLinkedSourceControl = (currentItem: TimelineItem): React.ReactNode => {
    const collapseKey = getLinkedEntityCollapseKey(currentItem);
    if (!isCompact || !collapseKey || !onLinkedEntityCollapseChange ||
      !Object.keys(currentItem.source_timeline_items ?? {}).length) return null;

    const collapsed = Boolean(linkedEntityCollapseState[collapseKey]);
    return (
      <button
        type="button"
        className="rounded px-2 py-1 text-caption-bold text-subtext-color hover:text-default-font focus-visible:outline focus-visible:outline-focus-border"
        aria-expanded={!collapsed}
        onClick={() => onLinkedEntityCollapseChange(collapseKey, !collapsed)}
      >
        {collapsed ? 'Show linked timeline' : 'Hide linked timeline'}
      </button>
    );
  };

  const renderLinkedEntityFooter = (currentItem: TimelineItem, existingActionButtons?: React.ReactNode): React.ReactNode => {
    const tags = mergeTags(getTimelineTags(currentItem), getLinkedEntityTags(currentItem));
    return <TimelineDescriptionBlock tags={tags} actionButtons={existingActionButtons} />;
  };

  const renderLinkedEntityDetails = (
    currentItem: TimelineItem,
    cardProps: ReturnType<typeof createTimelineCard>,
    actionButtons: React.ReactNode,
    taskData = getLinkedTaskData(currentItem),
  ): React.ReactNode => {
    if (!isAlertItem(currentItem) && !isCaseItem(currentItem) && !isTaskItem(currentItem)) return null;

    const identifier = linkedIdentifier(currentItem);
    const metadata = {
      human_id: identifier,
      title: currentItem.title || identifier,
      description: getLinkedEntityDescription(currentItem)?.trim() === currentItem.description?.trim() ? undefined : getLinkedEntityDescription(currentItem),
      priority: currentItem.priority ?? undefined,
      created_at: currentItem.created_at || '',
      updated_at: getLinkedEntityUpdatedAt(currentItem) || '',
      assignee: currentItem.assignee,
    };

    let content: React.ReactNode;
    if (isAlertItem(currentItem)) {
      const alertData: Partial<AlertRead> & { title: string } = {
        ...metadata,
        id: currentItem.alert_id || 0,
        status: currentItem.status ?? 'NEW',
        source: (currentItem as TimelineItem & { source?: string }).source,
        case_id: (currentItem as TimelineItem & { case_id?: number }).case_id,
      };
      content = <AlertCardContent data={alertData} showTags={false} variant="timeline" />;
    } else if (isCaseItem(currentItem)) {
      const caseData: Partial<CaseRead> & { title: string } = {
        ...metadata,
        id: currentItem.case_id,
        status: currentItem.status ?? 'NEW',
        created_by: currentItem.created_by || 'System',
      };
      content = <CaseCardContent data={caseData} showTags={false} variant="timeline" />;
    } else {
      content = taskData && <TaskCardContent data={{ ...taskData, description: metadata.description }} showTags={false} variant="timeline" />;
    }

    cardProps.size = 'x-large';
    cardProps.title = buildEntityTitle(identifier, currentItem.title, isDarkTheme);
    clearCardLines(cardProps, { clearCharacterFlags: isTaskItem(currentItem) });
    return withEnrichmentBlocks(currentItem, content, renderLinkedEntityFooter(currentItem, actionButtons));
  };
  
  const threads = hideReplies ? [] : itemsToRender.map(groupItem =>
    getTimelineThread(groupItem, { entityId, entityType, linkedEntityCollapseState, includeLinkedSource: !compactPreview, expandLinkedSource: !isCompact }).slice(1));
  const hasVisibleChildren = threads.some(thread => thread.length > 0);
  const showGroupThreads = isGrouped && hasVisibleChildren;

  // Collect all item IDs for group-level actions
  const groupItemIds = isGrouped ? itemsToRender.filter(i => i.created_by && !isLinkedTimelineType(i.type) && !isDeletedItem(i)).flatMap(i => i.id ? [i.id] : []) : [];

  const renderCardContent = (
    timelineCurrentItem: TimelineItem, cardIndex: number, source: TimelineThreadEntry | undefined,
    cardVariant: 'compact' | 'full', detailToggle?: React.ReactNode,
  ): React.ReactNode => {
    const compactCard = cardVariant === 'compact';
    const multiline = standaloneCompact && compactCard;
    const cardEntityId = source?.sourceOwner?.entityId ?? entityId;
    const cardEntityType = source?.sourceOwner?.entityType ?? entityType;
    const id = timelineCurrentItem.id;
    const itemKey = id || `item-${cardIndex}`;
    const canReply = bodyOnly || !hideReplies;
    const hasLaterReplies = replyOnThread || (source ? !source.last : !!threads[cardIndex]?.length);
    if (isDeletedItem(timelineCurrentItem)) {
      const parentId = timelineCurrentItem.parent_id;
      const continueThread = canReply && (source?.reply || bodyOnly) && !source?.source && parentId && onReply
        ? () => onReply(parentId) : undefined;
      const deletedActions = !compactPreview &&
        <TimelineItemActions onReply={continueThread} replyOnThread={hasLaterReplies} detailToggle={detailToggle} />;
      if (multiline) return <CompactCard key={itemKey} item={timelineCurrentItem}
        timestamp={itemTimestamp(timelineCurrentItem, sortBy)} actions={deletedActions}>
        <strong>{getTimelineItemLabel(timelineCurrentItem.original_type)} removed</strong>
        <span className="text-subtext-color">Removed by {timelineItemAuthor(timelineCurrentItem)}</span>
      </CompactCard>;
      return <DeletedTimelineItem key={itemKey} item={timelineCurrentItem} variant={cardVariant} actions={deletedActions} />;
    }

    const isCurrentItemLinked = isLinkedTimelineType(timelineCurrentItem.type);
    const editable = !!id && !!timelineCurrentItem.created_by && !source?.source && !isCurrentItemLinked;
    const linkedTaskData = getLinkedTaskData(timelineCurrentItem);
    let editItem: (() => void) | undefined;
    if (!source?.source && linkedTaskData && linkedTaskData.id > 0 && onEditLinkedTask) {
      editItem = () => onEditLinkedTask(linkedTaskData);
    } else if (editable && onEdit) {
      editItem = () => onEdit(id);
    }
    const actions = !compactPreview && <TimelineItemActions
      detailToggle={detailToggle}
      flagged={!!timelineCurrentItem.flagged} highlighted={!!timelineCurrentItem.highlighted}
      replyOnThread={hasLaterReplies}
      onReply={editable && canReply && onReply ? () => onReply(id) : undefined}
      onFlag={editable && onFlag ? () => onFlag(id) : undefined}
      onHighlight={editable && onHighlight ? () => onHighlight(id) : undefined}
      onEdit={editItem}
      onDelete={editable && onDelete ? () => onDelete(id) : undefined}
    />;

    const isEnrichmentActive = isTimelineItemEnrichmentActive(timelineCurrentItem);
    const headerActions = <>
      {isEnrichmentActive && <LoaderCircle size={16} className="animate-spin text-subtext-color" aria-label="Enrichment in progress" />}
      {actions}
    </>;
    const renderCompact: RenderCompact | undefined = multiline ? (summary, footer) =>
      <CompactCard key={itemKey} item={timelineCurrentItem} label={getNoteActivity(timelineCurrentItem)?.label}
        timestamp={itemTimestamp(timelineCurrentItem, sortBy)} actions={headerActions} footer={footer}>
        {summary}
      </CompactCard> : undefined;

    if (isAIAgentSessionItem(timelineCurrentItem)) {
      return <AIAgentSessionCard key={itemKey} item={timelineCurrentItem} embedded={compactPreview} renderCompact={renderCompact} variant={cardVariant} actions={actions} entityType={cardEntityType} />;
    }
    if (isAIAgentItem(timelineCurrentItem)) {
      return <AIAgentActivityCard key={itemKey} item={timelineCurrentItem} embedded={compactPreview} renderCompact={renderCompact} variant={cardVariant} actions={actions} entityType={cardEntityType} />;
    }

    const isEnrichable = !source?.source && !!entityType && entityId !== null && isTimelineItemEnrichable(timelineCurrentItem);
    const refreshEnrichmentButton = renderRefreshEnrichmentAction(timelineCurrentItem, {
      enabled: isEnrichable,
      isActive: isEnrichmentActive,
      isPending: enqueueItemEnrichment.isPending,
      pendingItemId: enqueueItemEnrichment.variables?.itemId,
      onEnqueue: (itemId) => enqueueItemEnrichment.mutate({ itemId }),
    });

    const href = getItemDetailHref(timelineCurrentItem);
    const nativeActions = isCurrentItemLinked ? <>
      {refreshEnrichmentButton}
      {!source?.source && renderLinkedSourceControl(timelineCurrentItem)}
      {href && renderOpenEntityAction(href, `Open ${getSourceEntityDisplayLabel(timelineCurrentItem)}`)}
    </> : refreshEnrichmentButton;
    const cardConfig = createTimelineCard(timelineCurrentItem, {
      size: compactCard ? 'small' : 'x-large',
      variant: cardVariant,
      multiline,
      alertId: cardEntityId,
      entityType: cardEntityType,
      actionButtons: nativeActions,
      resolveLinkTemplates: true,
    });

    const { children: cardChildren, actionButtons: cardActionButtons, _item, rowSummary, ...baseCardProps } = cardConfig;

    baseCardProps.enableCopyInteractions = !isCurrentItemLinked;
    if (compactCard && (isTaskItem(timelineCurrentItem) || isAlertItem(timelineCurrentItem) || isCaseItem(timelineCurrentItem))) {
      const { priority, status } = timelineCurrentItem;
      const state = isTaskItem(timelineCurrentItem) ? taskStatusToUIState(normalizeTaskStatus(status))
        : isAlertItem(timelineCurrentItem) ? alertStatusToUIState(timelineCurrentItem.status ?? 'NEW')
        : caseStatusToUIState(timelineCurrentItem.status ?? 'NEW');
      if (renderCompact) return renderCompact(
        <EntitySummary item={timelineCurrentItem} state={state} identifier={linkedIdentifier(timelineCurrentItem)} />,
        renderLinkedEntityFooter(timelineCurrentItem, cardActionButtons),
      );
      baseCardProps.line2 = <span className="flex flex-wrap items-center gap-1">
        {status && <State state={state} />}
        {priority && <Priority priority={priorityToUIPriority(priority)} />}
      </span>;
    }

    const note = isNoteItem(timelineCurrentItem);
    if (note) {
      clearCardLines(baseCardProps);
      baseCardProps.title = getNoteActivity(timelineCurrentItem)?.label || 'Note';
      baseCardProps.enableCopyInteractions = false;
    } else if ((!hasHandler(timelineCurrentItem.type || '') || isTaskItem(timelineCurrentItem)) && baseCardProps.line1 === timelineCurrentItem.description) {
      baseCardProps.line1 = undefined;
      baseCardProps.line1Icon = undefined;
    }
    const footer = <TimelineDescriptionBlock tags={getTimelineTags(timelineCurrentItem)} actionButtons={cardActionButtons} />;
    const cardBody = note ? null : cardChildren;

    if (renderCompact) return renderCompact(
      <><CompactSummary item={timelineCurrentItem} config={cardConfig} />{cardBody}</>, footer,
    );

    const children = isCurrentItemLinked
      ? compactCard ? renderLinkedEntityFooter(timelineCurrentItem, cardActionButtons)
        : renderLinkedEntityDetails(timelineCurrentItem, baseCardProps, cardActionButtons, linkedTaskData)
      : compactCard ? <>{cardBody}{footer}</> : withEnrichmentBlocks(timelineCurrentItem, cardBody, footer);

    const baseCardElement = (
      <TimelineCard key={itemKey} {...baseCardProps} compact={compactCard} embedded={compactPreview} headerActions={headerActions} description={timelineCurrentItem.description}>
        {children}
      </TimelineCard>
    );

    return baseCardElement;
  };

  const renderCard = (currentItem: TimelineItem, cardIndex: number, entry?: TimelineThreadEntry) => {
    if (!isCompact || compactPreview || bodyOnly || !currentItem.id) {
      return renderCardContent(currentItem, cardIndex, entry, rendererVariant);
    }
    const owner = entry?.sourceOwner;
    const sourceScope = owner ? `.source.${owner.entityType}.${owner.entityId}` : '';
    const key = `intercept.timeline-item-detail.${entityType ?? 'alert'}.${entityId}${sourceScope}.${currentItem.id}`;
    return <ExpandableCompactItem key={key} storageKey={key}>
      {(variant, toggle) => <>
        {variant === 'full' && <ActivityAttribution username={timelineItemAuthor(currentItem)}
          action={itemAction(currentItem)}
          displayItemId={currentItem.id} timestampValue={itemTimestamp(currentItem, sortBy)}
          flagged={currentItem.flagged} highlighted={currentItem.highlighted} edited={currentItem.audit?.edited === true} />}
        {renderCardContent(currentItem, cardIndex, entry, variant, toggle)}
      </>}
    </ExpandableCompactItem>;
  };

  const renderThread = (thread: TimelineThreadEntry[]) => thread.length > 0 ? (
    <div className={compactPreview ? 'w-full' : threadStyles.cardReplies}>
      {thread.map((entry, replyIndex) => {
        const { item: reply, source: isSourceItem } = entry;
        const isReplyDeleted = isDeletedItem(reply);
        const replyActivity = getNoteActivity(reply);
        const ReplyItemIcon = replyActivity?.icon ?? getTimelineItemIcon(isReplyDeleted ? reply.original_type : reply.type || 'note');
        const replyAction = itemAction(reply);
        const replyUsername = timelineItemAuthor(reply);
        const isLastReply = entry.last;

        const replyContents = renderCard(reply, replyIndex, entry);
        const replyTimestampValue = isReplyDeleted ? getDeletedItemTimestamp(reply) : reply.timestamp || null;
        const replyCreatedAtValue = isReplyDeleted
          ? reply.original_created_at || getDeletedItemTimestamp(reply)
          : reply.created_at || null;

        return (
          <ActivityItem
            key={`${reply.id ?? 'reply'}-${replyIndex}`}
            role="group"
            aria-label={`${isSourceItem ? 'Linked source item' : 'Reply'}, level 1`}
            id={reply.id ? `timeline-item-${reply.id}` : undefined}
            username={replyUsername}
            icon={<ReplyItemIcon />}
            flagged={reply.flagged}
            highlighted={reply.highlighted}
            action={replyAction}
            displayItemId={compactPreview ? undefined : reply.id}
            timestampValue={replyTimestampValue}
            createdAtValue={replyCreatedAtValue}
            sortBy={sortBy}
            edited={reply.audit?.edited === true}
            hideAttribution={standaloneCompact}
            hideRail={compactPreview}
            detail={rendererVariant}
            isReply
            className={cn('min-w-0', !compactPreview && threadStyles.cardReply)}
            threadBranch={!compactPreview && <TimelineThreadGuide segment={isLastReply ? 'end' : 'reply'} />}
            contents={replyContents}
          />
        );
      })}
    </div>
  ) : null;


  let contents: React.ReactNode;
  if (isDeletedItem(item)) {
    contents = renderCard(item, 0);
  } else {
    contents = (
      <div className={cn(
        "flex w-full min-w-0 flex-col",
        isCompact ? "gap-3" : "gap-4",
        compactPreview && !bodyOnly && "min-h-full flex-1",
      )}>
        {itemsToRender.map((currentItem, index) => {
          const card = renderCard(currentItem, index);
          const groupEditor = isGrouped && replyEditor?.parentId === currentItem.id ? replyEditor?.content : null;
          if (!groupEditor && !showGroupThreads && (!index || !currentItem.id)) return card;
          const thread = threads[index] ?? [];
          return (
            <div
              key={currentItem.id || index}
              id={index > 0 && currentItem.id ? `timeline-item-${currentItem.id}` : undefined}
              className="relative w-full min-w-0"
            >
              {thread.length > 0 && !compactPreview ? (
                <div className="relative">
                  <TimelineThreadGuide segment="start" className={threadStyles.groupStart} />
                  {card}
                </div>
              ) : card}
              {showGroupThreads && renderThread(thread)}
              {groupEditor && <div className="pl-8">{groupEditor}</div>}
            </div>
          );
        })}
      </div>
    );
  }

  if (bodyOnly) return <>{contents}</>;
  const replies = showGroupThreads ? null : renderThread(threads[0] ?? []);
  const editor = !isGrouped && replyEditor?.parentId === item.id ? replyEditor?.content : null;


  return (
    <ActivityItem
      key={item.id}
      id={`timeline-item-${item.id}`}
      username={username}
      icon={<ActivityIcon />}
      flagged={item.flagged}
      highlighted={item.highlighted}
      action={action}
      displayItemId={compactPreview ? undefined : item.id}
      timestampValue={isDeletedItem(item) ? getDeletedItemTimestamp(item) : item.timestamp || null}
      createdAtValue={isDeletedItem(item) ? item.original_created_at || getDeletedItemTimestamp(item) : item.created_at || null}
      sortBy={sortBy}
      edited={item.audit?.edited === true}
      hideAttribution={standaloneCompact}
      hideRail={compactPreview}
      detail={rendererVariant}
      hasReplies={hasVisibleChildren}
      end={index === total - 1 && !hasVisibleChildren} // Don't end if there are children
      contents={contents}
      replies={editor ? <>{replies}<div className="w-full pl-8">{editor}</div></> : replies}
      threadStart={replies && !compactPreview && <TimelineThreadGuide segment="start" className={threadStyles.cardStart} />}
      attributionActions={isGrouped && groupItemIds.length > 0 ? <TimelineItemActions group
        onFlag={onFlag && (() => groupItemIds.forEach(onFlag))}
        onHighlight={onHighlight && (() => groupItemIds.forEach(onHighlight))}
        onDelete={onDeleteBatch && (() => onDeleteBatch(groupItemIds))}
      /> : undefined}
    />
  );
}

export default TimelineItemRenderer;
