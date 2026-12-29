import type { TimelineItem } from '@/types/timeline';
import { isAlertItem, isDeletedItem, isTaskItem } from '@/types/timeline';
import { getTimelineItems } from '@/utils/timelineHelpers';
import { getLinkedEntityCollapseKey, type LinkedEntityCollapseState } from './linkedEntityCollapse';

const INTERACTIVE_SELECTOR = [
  'a[href], button, input, select, textarea, label, summary',
  '[contenteditable]:not([contenteditable="false"]), [tabindex]',
  '[role="button"], [role="link"], [role="menuitem"], [role="tooltip"]',
].join(', ');

// The disclosure button is the keyboard target. Surface clicks are a shortcut,
// and must not intercept text selection, nested controls or portal events.
export function isTimelineSurfaceClick(event: React.MouseEvent<HTMLElement>) {
  const { currentTarget, target } = event;
  if (event.defaultPrevented || !(target instanceof Element) || !currentTarget.contains(target)) return false;
  const control = target.closest(INTERACTIVE_SELECTOR);
  if (control && currentTarget.contains(control)) return false;
  const selection = currentTarget.ownerDocument.getSelection();
  return !selection || selection.isCollapsed || !currentTarget.contains(selection.anchorNode);
}

export const timelineDetails = ['row', 'compact', 'full'] as const;
export type TimelineDetail = typeof timelineDetails[number];

export function readTimelineDetail<T extends TimelineDetail>(key: string | null, choices: readonly T[], fallback: T): T {
  if (!key) return fallback;
  try {
    return choices.find(choice => choice === window.localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function storeTimelineDetail(key: string | null, detail: TimelineDetail) {
  if (!key) return;
  try {
    window.localStorage.setItem(key, detail);
  } catch {
    // The control remains usable for this view if storage is unavailable.
  }
}

export interface TimelineThreadContext {
  entityId: number | null;
  entityType?: 'alert' | 'case' | 'task';
  linkedEntityCollapseState: LinkedEntityCollapseState;
  includeLinkedSource?: boolean;
  expandLinkedSource?: boolean;
}

type TimelineSource = { entityType: 'alert' | 'case' | 'task'; entityId: number };

export interface TimelineThreadEntry {
  item: TimelineItem;
  source: boolean;
  sourceOwner?: TimelineSource;
  reply: boolean;
  last: boolean;
}

function linksToCurrentEntity(item: TimelineItem, { entityType, entityId }: TimelineThreadContext) {
  return entityId !== null && (
    (entityType === 'alert' && isAlertItem(item) && item.alert_id === entityId)
    || (entityType === 'case' && item.type === 'case' && 'case_id' in item && item.case_id === entityId)
    || (entityType === 'task' && isTaskItem(item) && item.task_id === entityId)
  );
}

export function getTimelineThread(root: TimelineItem, context: TimelineThreadContext): TimelineThreadEntry[] {
  const entries: TimelineThreadEntry[] = [];
  const ancestors = new Set<TimelineItem>();

  function visit(item: TimelineItem, source: boolean, sourceOwner?: TimelineSource) {
    ancestors.add(item);
    entries.push({ item, source, sourceOwner, reply: entries.length > 0, last: false });
    const collapseKey = getLinkedEntityCollapseKey(item);
    const sources = context.includeLinkedSource !== false && !source && collapseKey && (context.expandLinkedSource || !context.linkedEntityCollapseState[collapseKey])
      && 'source_timeline_items' in item
      ? getTimelineItems({ timeline_items: item.source_timeline_items })
      : [];
    let owner: TimelineSource | undefined;
    if (isAlertItem(item) && item.alert_id) owner = { entityType: 'alert', entityId: item.alert_id };
    if (isTaskItem(item) && item.task_id) owner = { entityType: 'task', entityId: item.task_id };
    if (item.type === 'case' && 'case_id' in item) owner = { entityType: 'case', entityId: item.case_id };
    const children = [
      ...sources.map(child => ({ child, source: true, owner })),
      ...getTimelineItems({ timeline_items: item.replies }).map(child => ({ child, source, owner: sourceOwner })),
    ].filter(entry => !ancestors.has(entry.child) && !(entry.source && linksToCurrentEntity(entry.child, context)));
    children.forEach(entry => {
      visit(entry.child, entry.source, entry.owner);
    });
    ancestors.delete(item);
  }

  visit(root, false);
  entries[entries.length - 1].last = true;
  return entries;
}

export function timelineItemAuthor(item: TimelineItem) {
  return (isDeletedItem(item) ? item.deleted_by : item.created_by?.trim()) || 'System';
}

export function timelineNoteExcerpt(description?: string | null) {
  return description?.trim()
    .replace(/!?(?:\[([^\]]+)\])\([^)]+\)/g, '$1')
    .replace(/(?:^|\n)\s*(?:#{1,6}|>|[-*+])\s+/g, ' ')
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, '$2')
    .replace(/\s+/g, ' ').trim();
}
