import { isProcessTreeItem, isTaskItem, type TimelineItem } from '@/types/timeline';
import type { PICERLStage } from '@/types/caseRunbooks';
import { convertAlertNumericToHumanId, convertCaseNumericToHumanId, convertTaskNumericToHumanId } from '@/utils/humanIdHelpers';
import { getTimelineItemLabel, timelineFilterType } from '@/utils/timelineMapping';

export interface TimelineFilters {
  types: string[];
  stages: PICERLStage[];
  query: string;
}

export const EMPTY_FILTERS: TimelineFilters = { types: [], stages: [], query: '' };

export function selectItemTypes(filters: TimelineFilters, types: string[]): TimelineFilters {
  // A non-task type broadens the results again, so it must release the stage restriction.
  return { ...filters, types, stages: types.length === 1 && types[0] === 'task' ? filters.stages : [] };
}

export function selectTaskStages(filters: TimelineFilters, stages: PICERLStage[]): TimelineFilters {
  return { ...filters, types: stages.length ? ['task'] : filters.types, stages };
}

// Search each entry's own values. Replies are separate rows, and linked
// timelines, raw provider payloads and audit records aren't part of the item.
function timelineSearchText(item: TimelineItem) {
  const values = [getTimelineItemLabel(item.type || 'note')];
  const records = isProcessTreeItem(item) && Array.isArray(item.processes) ? [item, ...item.processes] : [item];
  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (key === 'parent_id' || key === 'enrichment_task_id' || key.endsWith('storage_key')) continue;
      if (typeof value === 'string' || typeof value === 'number') values.push(String(value));
      if (value === true) values.push(key.replace(/^is_/, '').replaceAll('_', ' '));
      if (Array.isArray(value)) {
        for (const entry of value) if (typeof entry === 'string') values.push(entry);
      }
    }
  }
  if ('case_id' in item && item.case_id) values.push(convertCaseNumericToHumanId(item.case_id));
  if ('alert_id' in item && item.alert_id) values.push(convertAlertNumericToHumanId(item.alert_id));
  if ('task_id' in item && item.task_id) values.push(convertTaskNumericToHumanId(item.task_id));
  return values.join(' ').toLowerCase();
}

// Timeline records are immutable query results. Cache by record so typing,
// panning and dragging never rebuild the same process tree's search text.
const searchText = new WeakMap<TimelineItem, string>();

export function createTimelineMatcher({ types, stages, query }: TimelineFilters) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (item: TimelineItem) => {
    if (types.length && !types.includes(timelineFilterType(item.type) || 'note')) return false;
    if (stages.length && (!isTaskItem(item) || !item.picerl_stage || !stages.includes(item.picerl_stage))) return false;
    if (!terms.length) return true;
    const text = searchText.get(item) ?? timelineSearchText(item);
    searchText.set(item, text);
    return terms.every(term => text.includes(term));
  };
}
