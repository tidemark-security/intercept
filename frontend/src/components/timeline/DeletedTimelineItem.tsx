import type { ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { CopyableTimestamp } from '@/components/data-display/CopyableTimestamp';
import { isDeletedItem, type DeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import type { TimelineDetail } from './timelineDetail';

function getOriginalTypeLabel(type: string | undefined) {
  if (!type) return 'item';
  const mappedLabel = getTimelineItemLabel(type);
  if (mappedLabel !== 'Event') return mappedLabel.toLowerCase();
  return type.split('_').filter(Boolean).join(' ') || 'item';
}

export function getDeletedItemAction(item: TimelineItem) {
  if (!isDeletedItem(item)) return 'deleted an item';
  const label = getOriginalTypeLabel(item.original_type);
  return `deleted ${/^[aeiou]/i.test(label.trim()) ? 'an' : 'a'} ${label}`;
}

export function DeletedTimelineItem({ item, variant, actions }: { item: DeletedItem; variant: TimelineDetail; actions?: ReactNode }) {
  const originalType = getOriginalTypeLabel(item.original_type);

  if (variant === 'row') {
    return <span className="text-subtext-color">Deleted {originalType}</span>;
  }

  if (variant === 'compact') {
    return (
      <div className="[container:timeline-card/inline-size] flex w-full min-w-0 items-center gap-2 px-2 py-1 text-caption font-caption text-subtext-color">
        <span className="truncate">Original type · {originalType}</span>
        {actions}
      </div>
    );
  }

  return (
    <div className="[container:timeline-card/inline-size] flex w-full min-w-0 flex-col gap-2 rounded-md bg-neutral-50 px-3 py-2">
      <div className="flex items-center gap-2">
        <p className="flex items-center gap-2 text-body-bold font-body-bold text-default-font">
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          This item has been deleted
        </p>
        {actions}
      </div>
      <p className="break-words text-caption font-caption text-subtext-color">
        Original type: {originalType} · Deleted by {item.deleted_by || 'System'}
      </p>
      <CopyableTimestamp value={item.deleted_at} label="Deleted at" />
    </div>
  );
}
