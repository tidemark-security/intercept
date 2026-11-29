import type { TimelineItem } from '@/types/timeline';
import type { ProcessItem } from '@/types/generated/models/ProcessItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { Hash, Terminal, User } from 'lucide-react';

export function isProcessItem(item: TimelineItem): item is TimelineItem & ProcessItem {
  return item.type === 'process';
}

export function handleProcessItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isProcessItem(item)) {
    throw new Error('Item is not a ProcessItem');
  }

  const name = item.process_name || 'Process';
  const pid = item.process_id == null ? undefined : `PID: ${item.process_id}`;
  if (options.variant === 'row') {
    return { rowSummary: [name, pid].filter(Boolean).join(' · ') };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('process');
  return {
    title: name,
    line1: pid,
    line1Icon: pid ? <Hash /> : undefined,
    line2: item.command_line ? <code>{item.command_line}</code> : undefined,
    line2Icon: item.command_line ? <Terminal /> : undefined,
    line3: !compact && item.user_account ? `User: ${item.user_account}` : undefined,
    line3Icon: !compact && item.user_account ? <User /> : undefined,
    metadataItems: compact ? undefined : [
      { key: 'parent', label: 'Parent PID', value: item.parent_process_id },
      { key: 'exit', label: 'Exit code', value: item.exit_code },
      { key: 'duration', label: 'Duration', value: item.duration == null ? undefined : `${item.duration} s` },
    ],
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
