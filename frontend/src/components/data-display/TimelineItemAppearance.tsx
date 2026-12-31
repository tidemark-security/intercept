import type { ReactNode } from 'react';
import { Flag, Highlighter } from 'lucide-react';
import { IconWithBackground } from '@/components/misc/IconWithBackground';
import { cn } from '@/utils/cn';
import styles from './TimelineItemAppearance.module.css';

interface TimelineItemStatus {
  flagged?: boolean;
  highlighted?: boolean;
}

export function timelineItemStatusClass({ flagged, highlighted }: TimelineItemStatus) {
  return cn(highlighted && styles.highlighted, flagged && styles.flagged);
}

export function TimelineTypeIcon({ icon, flagged, highlighted, reply, parent, plain = false }: TimelineItemStatus & {
  icon: ReactNode;
  plain?: boolean;
  reply?: boolean;
  parent?: boolean;
}) {
  return (
    <IconWithBackground
      aria-hidden="true"
      data-timeline-type-icon
      size="small"
      bevel={!plain}
      icon={icon}
      className={cn(
        'h-[var(--timeline-icon-size)] w-[var(--timeline-icon-size)]',
        styles.typeIcon,
        !plain && styles.tile,
        (reply || parent) && styles.threadIcon,
        flagged && styles.flaggedIcon,
        highlighted && styles.highlightedIcon,
        parent && styles.parentIcon,
      )}
    />
  );
}

export function TimelineRail({ className }: { className?: string }) {
  return <span aria-hidden="true" data-timeline-main-rail className={cn(styles.rail, className)} />;
}

export function TimelineStatusIndicators({ flagged, highlighted }: TimelineItemStatus) {
  return (
    <>
      {flagged && <Flag size={14} className={styles.flagMarker} role="img" aria-label="Flagged" />}
      {highlighted && <Highlighter size={14} className={styles.highlightMarker} role="img" aria-label="Highlighted" />}
    </>
  );
}
