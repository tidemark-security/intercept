import {
  ArrowRightLeft, Bot, CircleCheck, ClipboardCheck, CopyX, Link2, ListChecks, LockKeyhole, UserRound, type LucideIcon,
} from 'lucide-react';
import { isDeletedItem, isNoteItem, isTaskItem, type TimelineItem } from '@/types/timeline';
import type { TaskRead } from '@/types/generated/models/TaskRead';
import type { TaskStatus } from '@/types/generated/models/TaskStatus';
import type { TimelineActivityKind } from '@/types/generated/models/TimelineActivityKind';

export function getItemTimestamps(item: TimelineItem) {
  if (isDeletedItem(item)) return [
    { label: 'Deleted', value: item.deleted_at, relative: true },
    { label: 'Event', value: item.original_timestamp, relative: true },
  ];
  return [
    { label: 'Event', value: item.timestamp || item.created_at, relative: true },
    { label: 'Created', value: item.timestamp && item.created_at !== item.timestamp ? item.created_at : null },
  ];
}

function hasText(value: string | null | undefined): value is string {
  return !!value && value.trim().length > 0;
}

export function getTimelineTags(item: TimelineItem): string[] {
  const tags = (item as TimelineItem & { tags?: string[] | null }).tags;

  return Array.isArray(tags) ? tags : [];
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

export function getNoteActivity(item: TimelineItem) {
  const kind = isNoteItem(item) ? item.activity_kind : null;
  if (kind && Object.prototype.hasOwnProperty.call(NOTE_ACTIVITIES, kind)) {
    return NOTE_ACTIVITIES[kind];
  }
}

export function getLinkedEntityDescription(item: TimelineItem): string | undefined {
  const entityDescription = (item as TimelineItem & { entity_description?: string | null }).entity_description;

  return hasText(entityDescription) ? entityDescription : undefined;
}

export function normalizeTaskStatus(status: unknown): TaskStatus {
  return status === 'IN_PROGRESS' || status === 'DONE' ? status : 'TODO';
}

export function getLinkedEntityUpdatedAt(item: TimelineItem): string | null {
  return (item as TimelineItem & { updated_at?: string | null }).updated_at || item.created_at || null;
}

export function getLinkedTaskData(item: TimelineItem): TaskRead | null {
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
