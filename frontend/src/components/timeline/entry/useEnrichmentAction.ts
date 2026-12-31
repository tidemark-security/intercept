import { useToast } from '@/contexts/ToastContext';
import type { EntityType } from '@/hooks/queryKeys';
import { useEnqueueItemEnrichment } from '@/hooks/useEnqueueItemEnrichment';
import { isDeletedItem, type TimelineItem } from '@/types/timeline';
import { isTimelineItemEnrichable, isTimelineItemEnrichmentActive, isTimelineItemEnrichmentFailed } from '../timelineUtils';

export interface EnrichmentAction {
  label: 'Enrich' | 'Refresh' | 'Retry' | 'Enriching';
  busy: boolean;
  run: () => void;
}

export function useEnrichmentAction(
  item: TimelineItem, entityType: EntityType, entityId: number | null, editable: boolean,
): EnrichmentAction | undefined {
  const { showToast } = useToast();
  const enqueue = useEnqueueItemEnrichment(entityType, entityId, {
    onError: () => showToast('Could not start enrichment', 'Please try again.', 'error'),
  });
  const itemId = item.id;
  if (!editable || !itemId || entityId == null || isDeletedItem(item) || !isTimelineItemEnrichable(item)) return;

  const busy = enqueue.isPending || isTimelineItemEnrichmentActive(item);
  const completed = item.enrichment_status?.trim().toLowerCase() === 'complete'
    || Object.keys(item.enrichments ?? {}).some(key => key !== 'system');
  return {
    label: busy ? 'Enriching' : isTimelineItemEnrichmentFailed(item) ? 'Retry' : completed ? 'Refresh' : 'Enrich',
    busy,
    run: () => enqueue.mutate({ itemId }),
  };
}
