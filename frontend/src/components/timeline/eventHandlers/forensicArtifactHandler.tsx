import styles from '../rows/Row.module.css';
import { Badge } from '@tidemark-security/ux';
import { Digest } from '../rows/Evidence';
import type { TimelineItem } from '@/types/timeline';
import type { ForensicArtifactItem } from '@/types/generated/models/ForensicArtifactItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { Fingerprint, Link } from 'lucide-react';

export function isForensicArtifactItem(item: TimelineItem): item is TimelineItem & ForensicArtifactItem {
  return item.type === 'forensic_artifact';
}

export function handleForensicArtifactItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isForensicArtifactItem(item)) {
    throw new Error('Item is not a ForensicArtifactItem');
  }

  if (options.variant === 'row') {
    const hash = item.hash && (item.hash.length > 16
      ? `${item.hash.slice(0, 12)}…${item.hash.slice(-4)}`
      : item.hash);
    return {
      rowContent: item.hash ? (
        <>
          {item.hash_type && <><Badge variant="neutral">{item.hash_type.toUpperCase()}</Badge><span className={styles.connector} /></>}
          <Digest value={item.hash} />
        </>
      ) : undefined,
      rowSummary: [item.hash_type?.toUpperCase(), hash].filter(Boolean).join(' · ') || 'Forensic Artifact',
    };
  }

  const compact = options.variant === 'compact';
  const hashType = item.hash_type?.toUpperCase();
  const Icon = getTimelineIcon('forensic_artifact');

  return {
    title: compact && item.hash && item.hash.length > 16 ? `${item.hash.slice(0, 12)}…${item.hash.slice(-4)}` : item.hash || 'Forensic Artifact',
    titleCopyText: item.hash || undefined,
    line1: hashType,
    line1Icon: hashType && <Fingerprint />,
    line2: compact ? undefined : item.url || undefined,
    line2Icon: !compact && item.url ? <Link /> : undefined,
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
