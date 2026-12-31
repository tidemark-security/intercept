import type { RefObject } from 'react';
import { TimestampLabel } from '@/components/data-display/TimestampPopover';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import { isAIAgentItem, isAIAgentSessionItem, isDeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemSortValue } from '@/utils/timelineHelpers';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { createTimelineCard } from '../TimelineCardFactory';
import { getNoteActivity } from '../timelineItemMetadata';
import { timelineNoteExcerpt } from '../timelineDetail';
import { ItemNavigator } from '@/components/navigation/ItemNavigator';
import { pointToItem } from '@/components/navigation/navigationTarget';

interface Props {
  items: TimelineItem[];
  list: RefObject<HTMLOListElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  sortBy?: 'timestamp' | 'created_at';
}

function label(item: TimelineItem) {
  return isDeletedItem(item) ? 'Deleted item' : getNoteActivity(item)?.label ?? getTimelineItemLabel(item.type || 'note');
}

// Only build a summary for the inspected item. Never mount another interactive card.
function summary(item: TimelineItem) {
  if (isDeletedItem(item)) return item.deleted_by;
  if (isAIAgentItem(item)) return item.command_line || item.file_path || item.endpoint || item.tool_name || item.agent_name;
  if (isAIAgentSessionItem(item)) return item.session.agent || item.session.harness;
  if (item.type === 'note') return timelineNoteExcerpt(item.description);
  return createTimelineCard(item, { variant: 'row' }).rowSummary || timelineNoteExcerpt(item.description);
}

export function TimelineNavigator({ items, list, scrollRef, sortBy }: Props) {
  return <ItemNavigator items={items} list={list} scrollRef={scrollRef}
    onJump={pointToItem}
    targetSelector="[data-link-scope] > [data-timeline-surface] > [data-timeline-card]"
    ariaLabel="Navigate timeline items"
    getLabel={label}
    getMarker={item => item.flagged ? { accent: 'flagged', className: appearance.flagMarker }
      : item.highlighted ? { accent: 'highlighted', className: appearance.highlightMarker } : {}}
    renderPreview={preview => <>
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate text-body-bold font-body-bold">{label(preview)}</strong>
        <TimestampLabel value={getTimelineItemSortValue(preview, sortBy)} />
      </div>
      <div className="line-clamp-2 break-words text-subtext-color">{summary(preview)}</div>
    </>}
  />;
}
