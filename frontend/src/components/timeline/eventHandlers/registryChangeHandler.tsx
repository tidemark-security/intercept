import type { TimelineItem } from '@/types/timeline';
import type { RegistryChangeItem } from '@/types/generated/models/RegistryChangeItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { Edit } from 'lucide-react';

export function isRegistryChangeItem(item: TimelineItem): item is TimelineItem & RegistryChangeItem {
  return item.type === 'registry_change';
}

export function handleRegistryChangeItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isRegistryChangeItem(item)) {
    throw new Error('Item is not a RegistryChangeItem');
  }

  const operation = item.operation
    ? item.operation.toUpperCase()
    : 'MODIFIED';

  if (options.variant === 'row') {
    return {
      rowSummary: [operation, item.registry_key, item.registry_value].filter(Boolean).join(' · '),
    };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('registry_change');
  const value = item.registry_value ? `Value: ${item.registry_value}` : undefined;
  return {
    title: item.registry_key ? `${item.registry_key}` : 'Registry Change',
    line1: compact ? [operation, value].filter(Boolean).join(' · ') : value,
    line1Icon: compact || value ? <Edit /> : undefined,
    line2: compact ? undefined : `Operation: ${operation}`,
    line2Icon: compact ? undefined : <Edit />,
    metadataItems: compact ? undefined : [
      { key: 'old', label: 'Previous data', value: item.old_data },
      { key: 'new', label: 'New data', value: item.new_data },
      { key: 'account', label: 'User account', value: item.user_account },
    ],
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
}
