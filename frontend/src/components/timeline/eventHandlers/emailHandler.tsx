import type { TimelineItem } from '@/types/timeline';
import type { EmailItem } from '@/types/generated/models/EmailItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';


export function isEmailItem(item: TimelineItem): item is TimelineItem & EmailItem {
  return item.type === 'email';
}

export function handleEmailItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isEmailItem(item)) {
    throw new Error('Item is not an EmailItem');
  }

  const subject = item.subject || 'Email';
  const correspondents = [item.sender, item.recipient].filter(Boolean).join(' → ');
  if (options.variant === 'row') {
    return { rowSummary: [subject, correspondents].filter(Boolean).join(' · ') };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('email');

  return {
    title: subject,
    line1: compact ? (item.sender && item.recipient ? correspondents : item.sender ? `From: ${item.sender}` : item.recipient ? `To: ${item.recipient}` : undefined) : undefined,
    metadataItems: compact ? undefined : [
      { key: 'from', label: 'From', value: item.sender },
      { key: 'to', label: 'To', value: item.recipient },
      { key: 'message', label: 'Message ID', value: item.message_id },
    ],
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
