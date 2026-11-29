import type { TimelineItem } from '@/types/timeline';
import type { NetworkTrafficItem } from '@/types/generated/models/NetworkTrafficItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';


export function isNetworkTrafficItem(item: TimelineItem): item is TimelineItem & NetworkTrafficItem {
  return item.type === 'network_traffic';
}

function formatBytes(bytes: number | undefined | null): string | undefined {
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
      rowSummary: [endpoints, item.protocol].filter(Boolean).join(' · ') || 'Network Traffic',
    };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('network_traffic');
  const bytesDisplay = formatBytes(item.bytes_sent);

  return {
    title: endpoints || 'Network Traffic',
    line1: item.protocol || undefined,
    metadataLayout: 'two-column',
    metadataItems: compact ? undefined : [
      { key: 'sent', label: 'Bytes sent', value: bytesDisplay },
      { key: 'received', label: 'Bytes received', value: formatBytes(item.bytes_received) },
      { key: 'duration', label: 'Duration', value: item.duration == null ? undefined : `${item.duration} s` },
    ],
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
