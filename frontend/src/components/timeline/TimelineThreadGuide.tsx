import { cn } from '@/utils/cn';
import styles from './TimelineThreadGuide.module.css';

export function TimelineThreadGuide({
  segment, row = false, className,
}: {
  segment: 'start' | 'reply' | 'end' | 'continuation';
  row?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn(styles.guide, row && styles.row, styles[segment], className)}>
      <span className={styles.stem} data-timeline-thread-stem />
      {(segment === 'reply' || segment === 'end') && <span className={styles.elbow} data-timeline-branch />}
    </span>
  );
}
