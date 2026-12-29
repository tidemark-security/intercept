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
import { NetworkTrafficTable } from './NetworkTrafficTable';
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
import type { CaseRead } from '@/types/generated/models/CaseRead';
import type { CaseStatus } from '@/types/generated/models/CaseStatus';
import {
  getTimelineItemIcon,
  getTimelineItemAction,
  getTimelineItemLabel,
} from '@/utils/timelineMapping';
import { isAIAgentSessionItem, isAIAgentItem, isAlertItem, isDeletedItem, isNetworkTrafficItem, isNoteItem, isTaskItem } from '@/types/timeline';
import type { CaseItem } from '@/types/generated/models/CaseItem';
import { convertNumericToAlertId, convertNumericToHumanId } from '@/utils/caseHelpers';
import { useEnqueueItemEnrichment } from '@/hooks/useEnqueueItemEnrichment';
import { cn } from '@/utils/cn';

import { IconButton } from '@/components/buttons/IconButton';

import { ArrowRight, LoaderCircle, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { getLinkedEntityDescription, getLinkedEntityUpdatedAt, getLinkedTaskData, getNoteActivity, getTimelineTags, normalizeTaskStatus } from './timelineItemMetadata';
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
  storageKey: string | null;
  children: (variant: 'compact' | 'full', toggle: React.ReactNode, onExpand: () => void) => React.ReactNode;
}) {
  const [variant, setVariant] = React.useState(() => readTimelineDetail(storageKey, ['compact', 'full'], 'compact'));
  const expanded = variant === 'full';
  const label = expanded ? 'Collapse item details' : 'Expand item details';
  const restoreFocus = React.useRef(false);
  const toggle = () => {
    const next = expanded ? 'compact' : 'full';
    setVariant(next);
    storeTimelineDetail(storageKey, next);
  };
  return children(variant, <IconButton
    size="small" variant="neutral-tertiary" aria-label={label} title={label} aria-expanded={expanded}
    icon={expanded ? <ChevronUp /> : <ChevronDown />}
    ref={button => {
      if (button && restoreFocus.current) {
        button.focus({ preventScroll: true });
        restoreFocus.current = false;
      }
    }}
    onClick={event => {
      restoreFocus.current = event.detail === 0;
      toggle();
    }}
  />, toggle);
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

function withEnrichmentBlocks(
  item: TimelineItem,
  bodyChildren: React.ReactNode,
  footerChildren?: React.ReactNode
): React.ReactNode {
  return (
    <>
      {bodyChildren}
      {isNetworkTrafficItem(item) ? <NetworkTrafficTable item={item} /> : <>
        <CrossCaseObservableEnrichmentBlock item={item} />
        <MaxMindEnrichmentBlock item={item} />
      </>}
      <GoogleWorkspaceEnrichmentBlock item={item} />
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
  /** Timeline item to render */
  item: TimelineItem;
  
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
  

  
  /** Handler for replying to a timeline item */
  onReply?: (itemId: string) => void;
  replyEditor?: { parentId: string; content: React.ReactNode };
  /** An expanded table row gets its thread position from the table. */
  replyOnThread?: boolean;
  
  /** Sort field to determine which timestamp to display */
  sortBy?: 'created_at' | 'timestamp';

  /** Hide timeline rail/icon chrome for compact embedded previews. */
  compactPreview?: boolean;

  /** Compare copies with local marks and expansion, without duplicating the timeline anchor. */
  isolatedPreview?: boolean;
  resolveLinkTemplates?: boolean;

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
 * ```
 */
export function TimelineItemRenderer({
  item,
  index,
  total,
  entityId,
  entityType,
  onFlag,
  onHighlight,
  onEdit,
  onEditLinkedTask,
  onDelete,
  onReply,
  replyEditor,
  replyOnThread = false,
  sortBy = 'created_at',
  compactPreview = false,
  isolatedPreview = false,
  resolveLinkTemplates = true,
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
  
  const thread = hideReplies ? [] : getTimelineThread(item, {
    entityId, entityType, linkedEntityCollapseState, includeLinkedSource: !compactPreview, expandLinkedSource: !isCompact,
  }).slice(1);
  const hasVisibleChildren = thread.length > 0;

  const renderCardContent = (
    timelineCurrentItem: TimelineItem, cardIndex: number, source: TimelineThreadEntry | undefined,
    cardVariant: 'compact' | 'full', detailToggle?: React.ReactNode, onExpand?: () => void,
  ): React.ReactNode => {
    const compactCard = cardVariant === 'compact';
    const multiline = standaloneCompact && compactCard;
    const cardEntityId = source?.sourceOwner?.entityId ?? entityId;
    const cardEntityType = source?.sourceOwner?.entityType ?? entityType;
    const id = timelineCurrentItem.id;
    const itemKey = id || `item-${cardIndex}`;
    const canReply = bodyOnly || !hideReplies;
    const hasLaterReplies = replyOnThread || (source ? !source.last : hasVisibleChildren);
    const isCurrentItemLinked = isLinkedTimelineType(timelineCurrentItem.type);
    const editable = !!id && !!timelineCurrentItem.created_by && !source?.source && !isCurrentItemLinked && !isDeletedItem(timelineCurrentItem);
    const canMark = id && (isolatedPreview || editable);
    const marks = {
      flagged: !!timelineCurrentItem.flagged,
      highlighted: !!timelineCurrentItem.highlighted,
      onFlag: canMark && onFlag ? () => onFlag(id) : undefined,
      onHighlight: canMark && onHighlight ? () => onHighlight(id) : undefined,
    };
    if (isDeletedItem(timelineCurrentItem)) {
      const parentId = timelineCurrentItem.parent_id;
      const continueThread = canReply && (source?.reply || bodyOnly) && !source?.source && parentId && onReply
        ? () => onReply(parentId) : undefined;
      const deletedActions = !compactPreview &&
        <TimelineItemActions {...marks} onReply={continueThread} replyOnThread={hasLaterReplies} detailToggle={detailToggle} />;
      if (multiline) return <CompactCard key={itemKey} item={timelineCurrentItem}
        onExpand={onExpand} timestamp={itemTimestamp(timelineCurrentItem, sortBy)} actions={deletedActions}>
        <strong>{getTimelineItemLabel(timelineCurrentItem.original_type)} removed</strong>
        <span className="text-subtext-color">Removed by {timelineItemAuthor(timelineCurrentItem)}</span>
      </CompactCard>;
      return <DeletedTimelineItem key={itemKey} item={timelineCurrentItem} variant={cardVariant} actions={deletedActions} />;
    }

    const linkedTaskData = getLinkedTaskData(timelineCurrentItem);
    let editItem: (() => void) | undefined;
    if (!source?.source && linkedTaskData && linkedTaskData.id > 0 && onEditLinkedTask) {
      editItem = () => onEditLinkedTask(linkedTaskData);
    } else if (editable && onEdit) {
      editItem = () => onEdit(id);
    }
    const actions = !compactPreview && <TimelineItemActions
      detailToggle={detailToggle}
      {...marks}
      replyOnThread={hasLaterReplies}
      onReply={editable && canReply && onReply ? () => onReply(id) : undefined}
      onEdit={editItem}
      onDelete={editable && onDelete ? () => onDelete(id) : undefined}
    />;

    const isEnrichmentActive = isTimelineItemEnrichmentActive(timelineCurrentItem);
    const headerActions = <>
      {isEnrichmentActive && <LoaderCircle size={16} className="animate-spin text-subtext-color" aria-label="Enrichment in progress" />}
      {actions}
    </>;
    const renderCompact: RenderCompact | undefined = multiline ? (summary, footer, config) =>
      <CompactCard key={itemKey} item={timelineCurrentItem} config={config} label={getNoteActivity(timelineCurrentItem)?.label}
        identifier={linkedIdentifier(timelineCurrentItem)}
        onExpand={onExpand} timestamp={itemTimestamp(timelineCurrentItem, sortBy)} actions={headerActions} footer={footer}>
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
      resolveLinkTemplates,
    });

    const { children: cardChildren, actionButtons: cardActionButtons, _item, rowSummary, ...baseCardProps } = cardConfig;

    baseCardProps.enableCopyInteractions = !isCurrentItemLinked;
    if (compactCard && (isTaskItem(timelineCurrentItem) || isAlertItem(timelineCurrentItem) || isCaseItem(timelineCurrentItem))) {
      const { priority, status } = timelineCurrentItem;
      const state = isTaskItem(timelineCurrentItem) ? taskStatusToUIState(normalizeTaskStatus(status))
        : isAlertItem(timelineCurrentItem) ? alertStatusToUIState(timelineCurrentItem.status ?? 'NEW')
        : caseStatusToUIState(timelineCurrentItem.status ?? 'NEW');
      if (renderCompact) return renderCompact(
        <EntitySummary item={timelineCurrentItem} state={state} />,
        renderLinkedEntityFooter(timelineCurrentItem, cardActionButtons),
        cardConfig,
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
      <><CompactSummary item={timelineCurrentItem} config={cardConfig} />{cardBody}</>, footer, cardConfig,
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
    return <ExpandableCompactItem key={key} storageKey={isolatedPreview ? null : key}>
      {(variant, toggle, onExpand) => <>
        {variant === 'full' && <ActivityAttribution username={timelineItemAuthor(currentItem)}
          action={itemAction(currentItem)}
          displayItemId={currentItem.id} timestampValue={itemTimestamp(currentItem, sortBy)}
          flagged={currentItem.flagged} highlighted={currentItem.highlighted} edited={currentItem.audit?.edited === true} />}
        {renderCardContent(currentItem, cardIndex, entry, variant, toggle, onExpand)}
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
        {renderCard(item, 0)}
      </div>
    );
  }

  if (bodyOnly) return <>{contents}</>;
  const replies = renderThread(thread);
  const editor = replyEditor?.parentId === item.id ? replyEditor?.content : null;


  return (
    <ActivityItem
      key={item.id}
      id={isolatedPreview ? undefined : `timeline-item-${item.id}`}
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
    />
  );
}

export default TimelineItemRenderer;
