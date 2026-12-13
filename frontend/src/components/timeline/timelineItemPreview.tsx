import { isAIAgentSessionItem, isAIAgentItem, isDeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { timelineNoteExcerpt } from './timelineDetail';
import { DeletedTimelineItem } from './DeletedTimelineItem';
import { AIAgentSessionCard } from './AIAgentSessionCard';
import { AIAgentActivityCard } from './AIAgentActivityCard';
import { createTimelineCard } from './TimelineCardFactory';

export function getTimelineItemPreview(item: TimelineItem) {
  if (isDeletedItem(item)) return { summary: <DeletedTimelineItem item={item} variant="row" /> };
  const note = timelineNoteExcerpt(item.description);
  if (isAIAgentSessionItem(item)) return { summary: <AIAgentSessionCard item={item} variant="row" />, note };
  if (isAIAgentItem(item)) return { summary: <AIAgentActivityCard item={item} variant="row" />, note };

  const summary = createTimelineCard(item, { variant: 'row' }).rowSummary || getTimelineItemLabel(item.type || 'note');
  return { summary, note: item.type !== 'note' && note !== summary ? note : undefined };
}
