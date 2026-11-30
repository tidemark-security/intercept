import type { ComponentProps } from 'react';
import { BaseCard } from '@/components/cards/BaseCard';
import MarkdownContent from '@/components/data-display/MarkdownContent';
import { cn } from '@/utils/cn';
import styles from './TimelineCard.module.css';

import { TimelinePreviewProvider } from './TimelineFullscreenAction';

type TimelineCardProps = ComponentProps<typeof BaseCard> & {
  compact?: boolean;
  embedded?: boolean;
  description?: string | null;
};

export function TimelineCard({ compact, embedded, description, className, ...props }: TimelineCardProps) {
  return <TimelinePreviewProvider><BaseCard
    {...props}
    narrative={description?.trim() && <div aria-label="Item note" className={cn('w-full min-w-0 break-words text-body text-default-font', compact && 'line-clamp-2')}>
      <MarkdownContent content={description} />
    </div>}
    data-timeline-card
    baseIcon={null}
    fillWidth
    size={compact ? 'small' : 'x-large'}
    className={cn(styles.card, compact && styles.compact, embedded && '!border-0 !bg-transparent', className)}
  /></TimelinePreviewProvider>;
}
