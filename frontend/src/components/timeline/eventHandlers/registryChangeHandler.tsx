import styles from '../rows/Row.module.css';
import type { TimelineItem } from '@/types/timeline';
import type { RegistryChangeItem } from '@/types/generated/models/RegistryChangeItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { ArrowRight, ChevronRight, Edit } from 'lucide-react';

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
      rowContent: (
        <>
          {item.registry_key && <span className={styles.registryKey} title={item.registry_key}>{item.registry_key}</span>}
          {item.registry_key && item.registry_value && <ChevronRight />}
          {item.registry_value && <span className={styles.primary} title={item.registry_value}>{item.registry_value}</span>}
          <span className={styles.trailing} title={operation}>{operation}</span>
          {item.old_data != null && <del className={styles.negative} title={item.old_data}>{item.old_data || '(empty)'}</del>}
          {item.old_data != null && item.new_data != null && <ArrowRight />}
          {item.new_data != null && <ins className={styles.positive} title={item.new_data}>{item.new_data || '(empty)'}</ins>}
        </>
      ),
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
