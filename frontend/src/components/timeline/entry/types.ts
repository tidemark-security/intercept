import type { CardConfig } from '@/components/timeline/TimelineCardFactory';
import type { TimelineItem } from '@/types/timeline';

export interface TimelineEvidenceProps {
  item: TimelineItem;
  size: 'row' | 'compact' | 'full';
  config: CardConfig;
}
