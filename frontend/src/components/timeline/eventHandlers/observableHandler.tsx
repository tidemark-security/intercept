/**
 * Observable Item Handler
 * 
 * Handler for ObservableItem timeline items (IOCs).
 * Observables display type and value information.
 */

import { getMaxMindRowFields } from '../MaxMindEnrichmentBlock';
import { asRecord, getNumber } from '../EnrichmentBlockShared';
import { Digest } from '../rows/Evidence';
import styles from '../rows/Row.module.css';
import type { TimelineItem } from '@/types/timeline';
import type { ObservableItem } from '@/types/generated/models/ObservableItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { Tag } from 'lucide-react';
/**
 * Check if item is an ObservableItem
 */
export function isObservableItem(item: TimelineItem): item is TimelineItem & ObservableItem {
  return item.type === 'observable';
}

/**
 * Format observable type for display
 */
function formatObservableType(type: string | undefined | null): string {
  if (!type) return 'Unknown';
  return type.replace(/_/g, ' ').toUpperCase();
}

/**
 * Handle ObservableItem timeline items.
 * 
 * Field mapping:
 * - Title: Observable value (most important - the actual IOC)
 * - Line1: Observable type (IP, Domain, Hash, etc.)
 * - Line2: Description (if present)
 * - Icon: Fingerprint
 * - Color: default (observables are neutral evidence)
 */
export function handleObservableItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isObservableItem(item)) {
    throw new Error('Item is not an ObservableItem');
  }

  const typeDisplay = formatObservableType(item.observable_type);
  const title = item.observable_value || 'Observable';
  if (options.variant === 'row') {
    const ip = item.observable_type === 'IP';
    const ipv4 = ip && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(title);
    const split = title.lastIndexOf('.');
    const { country, asn } = ip ? getMaxMindRowFields(item, title) : {};
    const matches = getNumber(asRecord(item.enrichments?.cross_case_observable)?.match_count)
      ?? getNumber(asRecord(item.enrichments?.lookup)?.matches);
    return {
      rowContent: (
        <>
          {item.observable_type && <span className={styles.secondary}>{ipv4 ? 'IPv4' : ip && title.includes(':') ? 'IPv6' : typeDisplay}</span>}
          {item.observable_type === 'HASH' ? <Digest value={title} /> : (
            <span className={styles.mono}>
              {ipv4 ? <><span className={styles.prefix}>{title.slice(0, split)}</span>{title.slice(split)}</> : title}
            </span>
          )}
          <span className={styles.space} />
          {country && <span className={styles.divided}>CC <span className={styles.accent}>{country}</span></span>}
          {asn != null && <span className={styles.divided}>ASN <span className={styles.accent}>{asn}</span></span>}
          {matches != null && <span className={styles.divided}>Lookup <span className={styles.accent}>{matches} {matches === 1 ? 'hit' : 'hits'}</span></span>}
        </>
      ),
      rowSummary: item.observable_type ? `${title} · ${typeDisplay}` : title,
    };
  }
  const Icon = getTimelineIcon('observable');

  return {
    title,
    line1: typeDisplay,
    line1Icon: <Tag />,
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.variant === 'compact' ? 'small' : options.size || 'large',
    actionButtons: options.actionButtons,
    _item: item,
  };
}
