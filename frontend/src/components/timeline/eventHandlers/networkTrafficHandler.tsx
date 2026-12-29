import { AddressEnrichment } from '../AddressEnrichment';
import styles from '../rows/Row.module.css';
import { ArrowRight } from 'lucide-react';
import type { TimelineItem } from '@/types/timeline';
import type { NetworkTrafficItem } from '@/types/generated/models/NetworkTrafficItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';


export function isNetworkTrafficItem(item: TimelineItem): item is TimelineItem & NetworkTrafficItem {
  return item.type === 'network_traffic';
}

export function formatBytes(bytes: number | undefined | null): string | undefined {
  if (bytes === undefined || bytes === null) return undefined;

  const sizes = ['B', 'KB', 'MB', 'GB'];
  if (bytes === 0) return '0 B';

  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const size = bytes / Math.pow(1024, i);

  return `${size.toFixed(2)} ${sizes[i]}`;
}

function formatEndpoint(ip?: string | null, port?: number | null) {
  if (!ip || port == null) return ip;
  return ip.includes(':') ? `[${ip}]:${port}` : `${ip}:${port}`;
}

function inlineEndpoint(ip?: string | null, port?: number | null) {
  if (!ip) return null;
  return (
    <span className={styles.mono} title={formatEndpoint(ip, port) ?? undefined}>
      {port != null && ip.includes(':') ? `[${ip}]` : ip}
      {port != null && <span className={styles.accent}>:{port}</span>}
    </span>
  );
}

export function handleNetworkTrafficItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isNetworkTrafficItem(item)) {
    throw new Error('Item is not a NetworkTrafficItem');
  }

  const source = formatEndpoint(item.source_ip, item.source_port);
  const destination = formatEndpoint(item.destination_ip, item.destination_port);
  const endpoints = [source, destination].filter(Boolean).join(' → ');
  if (options.variant === 'row') {
    return {
      rowContent: endpoints ? (
        <>
          {!destination && <span className={styles.secondary}>Source</span>}
          {inlineEndpoint(item.source_ip, item.source_port)}
          <AddressEnrichment row item={item} value={item.source_ip} />
          {source && destination
            ? <span className={styles.protocol}>{item.protocol}<ArrowRight /></span>
            : <span className={styles.secondary}>{item.protocol}</span>}
          {!source && <span className={styles.secondary}>Destination</span>}
          {inlineEndpoint(item.destination_ip, item.destination_port)}
          <AddressEnrichment row item={item} value={item.destination_ip} />
        </>
      ) : undefined,
      rowSummary: [endpoints, item.protocol].filter(Boolean).join(' · ') || 'Network Traffic',
    };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('network_traffic');
  const summary = [
    item.protocol,
    item.bytes_sent != null && `${formatBytes(item.bytes_sent)} sent`,
    item.bytes_received != null && `${formatBytes(item.bytes_received)} received`,
    item.duration != null && `${item.duration} s`,
  ].filter(Boolean).join(' · ');

  return {
    title: options.size === 'x-large' && !compact ? 'Network Traffic' : endpoints || 'Network Traffic',
    line1: compact ? item.protocol || undefined : summary || undefined,
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
