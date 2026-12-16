import type { ReactNode } from 'react';
import { CopyableItemId } from '@/components/data-display/ActivityItem';
import { CopyableTimestamp } from '@/components/data-display/CopyableTimestamp';
import { InlineMarkdown } from '@/components/data-display/InlineMarkdown';
import { TimelineStatusIndicators } from '@/components/data-display/TimelineItemAppearance';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { isDeletedItem, isNoteItem, type TimelineItem } from '@/types/timeline';
import { cn } from '@/utils/cn';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { timelineItemAuthor } from '../timelineDetail';
import { TimelinePreviewProvider } from '../TimelineFullscreenAction';
import card from '../TimelineCard.module.css';
import styles from './Compact.module.css';

export type RenderCompact = (summary: ReactNode, footer?: ReactNode) => ReactNode;

interface Props {
  item: TimelineItem;
  label?: string;
  timestamp?: string | null;
  actions: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export function CompactCard({ item, label, timestamp, children, actions, footer }: Props) {
  const deleted = isDeletedItem(item);
  const description = deleted ? '' : item.description?.trim() || '';
  const heading = isNoteItem(item) && description.match(/^(\*\*[^*\n]{1,120}\*\*)(?: +· +|\r?\n+)/);
  const body = heading ? description.slice(heading[0].length) : description;
  return <TimelinePreviewProvider>
    <div data-timeline-card data-compact={item.type} className={cn(card.card, card.compact, styles.card)}>
      <div className={styles.flow}>
        <span className="text-heading-3 font-heading-3">
          {deleted ? 'Deleted' : label || getTimelineItemLabel(item.type || 'note')}
        </span>
        <TimelineStatusIndicators flagged={item.flagged} highlighted={item.highlighted} />
        {item.audit?.edited && <span className={styles.soft}>(edited)</span>}
        <CopyableTimestamp value={timestamp} timeOnly variant="default-left" className="ml-auto" />
      </div>
      {children}
      {heading && <InlineMarkdown content={heading[1]} className={styles.title} />}
      {body && <div aria-label="Item note">
        <InlineMarkdown content={body.slice(0, 1000)}
          className="line-clamp-2 min-w-0 whitespace-normal break-words [&_code]:rounded-none" />
      </div>}
      {footer}
      <div data-timeline-attribution className={styles.attribution}>
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <span className="max-w-[55%] truncate" title={timelineItemAuthor(item)}>
            <QueueSearchText>{timelineItemAuthor(item)}</QueueSearchText>
          </span>
          {item.id && <CopyableItemId displayItemId={item.id} />}
        </div>
        {actions}
      </div>
    </div>
  </TimelinePreviewProvider>;
}
