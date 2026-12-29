import type { ReactNode } from 'react';
import { CopyableItemId } from '@/components/data-display/ActivityItem';
import { CopyableTimestamp } from '@/components/data-display/CopyableTimestamp';
import { InlineMarkdown } from '@/components/data-display/InlineMarkdown';
import { TimelineStatusIndicators } from '@/components/data-display/TimelineItemAppearance';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { isDeletedItem, isNoteItem, type TimelineItem } from '@/types/timeline';
import { cn } from '@/utils/cn';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { isTimelineSurfaceClick, timelineItemAuthor } from '../timelineDetail';
import { TimelinePreviewProvider } from '../TimelineFullscreenAction';
import { TimelineAccent, characteristicClass } from '../TimelineAccent';
import type { CardConfig } from '../TimelineCardFactory';
import card from '../TimelineCard.module.css';
import styles from './Compact.module.css';

export type RenderCompact = (summary: ReactNode, footer?: ReactNode, config?: CardConfig) => ReactNode;

interface Props {
  item: TimelineItem;
  label?: string;
  identifier?: string;
  config?: CardConfig;
  timestamp?: string | null;
  actions: ReactNode;
  onExpand?: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function CompactCard({ item, label, identifier, config, timestamp, children, actions, footer, onExpand }: Props) {
  const deleted = isDeletedItem(item);
  const typeLabel = deleted ? 'Deleted' : label || getTimelineItemLabel(item.type || 'note');
  const description = deleted ? '' : item.description?.trim() || '';
  const heading = isNoteItem(item) && description.match(/^(\*\*[^*\n]{1,120}\*\*)(?: +· +|\r?\n+)/);
  const body = heading ? description.slice(heading[0].length) : description;
  return <TimelinePreviewProvider>
    <div data-timeline-card data-compact={item.type}
      className={cn(card.card, card.compact, styles.card, onExpand && 'cursor-pointer hover:bg-neutral-100', characteristicClass(config?.system))}
      onClick={onExpand && (event => { if (isTimelineSurfaceClick(event)) onExpand(); })}>
      <div className={styles.header} data-timeline-attribution>
        <div className={styles.flow}>
          <span className="text-heading-3 font-heading-3">{typeLabel}</span>
          {identifier && identifier !== typeLabel && <span className={styles.signal}>{identifier}</span>}
          {config && <TimelineAccent config={config} showLabel={item.type === 'task'} />}
          <TimelineStatusIndicators flagged={item.flagged} highlighted={item.highlighted} />
        </div>
        <div className={styles.attribution}>
          <span className="max-w-[35%] shrink-0 truncate" title={timelineItemAuthor(item)}>
            <QueueSearchText>{timelineItemAuthor(item)}</QueueSearchText>
          </span>
          {item.audit?.edited && <span className="shrink-0">(edited)</span>}
          {item.id && <CopyableItemId displayItemId={item.id} />}
          <CopyableTimestamp value={timestamp} timeOnly variant="default-left" className="ml-auto shrink-0" />
        </div>
        {actions}
      </div>
      {children}
      {heading && <InlineMarkdown content={heading[1]} className={styles.title} />}
      {body && <div aria-label="Item note">
        <InlineMarkdown content={body.slice(0, 1000)}
          className="line-clamp-2 min-w-0 whitespace-normal break-words [&_code]:rounded-none" />
      </div>}
      {footer}
    </div>
  </TimelinePreviewProvider>;
}
