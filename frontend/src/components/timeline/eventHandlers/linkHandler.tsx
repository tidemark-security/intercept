import styles from '../rows/Row.module.css';
import { Address } from '../rows/Evidence';
import type { TimelineItem } from '@/types/timeline';
import type { LinkItem } from '@/types/generated/models/LinkItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { ExternalLink } from 'lucide-react';
import { toSafeHref } from '@/utils/safeUrl';

export function isLinkItem(item: TimelineItem): item is TimelineItem & LinkItem {
  return item.type === 'link';
}

export function handleLinkItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isLinkItem(item)) {
    throw new Error('Item is not a LinkItem');
  }

  const safeHref = toSafeHref(item.url);
  if (options.variant === 'row') {
    if (!safeHref) return { rowSummary: item.url || 'Link' };

    const destination = new URL(safeHref);
    return {
      rowContent: destination.host ? (
        <span className={styles.mono}>
          {destination.protocol}//<span className={styles.domain}>{destination.host}</span>
          {destination.pathname}{destination.search}{destination.hash}
        </span>
      ) : <Address value={destination.pathname || safeHref} />,
      rowSummary: destination.host
        ? `${destination.host}${destination.pathname === '/' ? '' : destination.pathname}`
        : destination.pathname || safeHref,
    };
  }

  const Icon = getTimelineIcon('link');
  return {
    title: item.url || 'Link',
    actionButtons: safeHref ? <>
      {options.actionButtons}
      <a className="inline-flex items-center gap-1 px-2 text-caption-bold hover:underline" href={safeHref} target="_blank" rel="noreferrer">
        <ExternalLink size={14} aria-hidden />Open in new tab
      </a>
    </> : options.actionButtons,
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.variant === 'compact' ? 'small' : options.size || 'large',
    _item: item,
  };
}
