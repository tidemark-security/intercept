import type { ReactNode } from 'react';
import { TimelineTags } from './TimelineTags';
import { TimelineFullscreenButton, useTimelinePreviews } from './TimelineFullscreenAction';
import styles from './TimelineCard.module.css';

export function TimelineDescriptionBlock({ tags, actionButtons }: {
  tags?: string[] | null;
  actionButtons?: ReactNode;
}) {
  const labels = tags?.map(tag => tag.trim()).filter(Boolean);
  const previews = useTimelinePreviews();
  const footer = (actionButtons || previews.length > 0) && <div data-timeline-description className={styles.footer}>
    {previews.length ? <>
      <div className="min-w-0 flex-1">{actionButtons}</div>
      <TimelineFullscreenButton previews={previews} />
    </> : actionButtons}
  </div>;
  if (!labels?.length) return footer ?? null;

  return <div className={styles.taggedFooter}>
    <TimelineTags tags={labels} />
    {footer}
  </div>;
}
