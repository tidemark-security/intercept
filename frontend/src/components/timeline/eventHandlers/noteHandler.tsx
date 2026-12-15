/**
 * Note Item Handler
 * 
 * Handler for NoteItem timeline items.
 * Notes display minimal card content since description is shown by parent timeline.
 */

import { InlineMarkdown } from '@/components/data-display/InlineMarkdown';
import styles from '../rows/Row.module.css';
import { timelineNoteExcerpt } from '../timelineDetail';
import type { TimelineItem } from '@/types/timeline';
import type { NoteItem } from '@/types/generated/models/NoteItem';
import { getTimelineIcon } from '@/utils/timelineIcons';
import MarkdownContent from '@/components/data-display/MarkdownContent';
import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

/**
 * Check if item is a NoteItem
 */
export function isNoteItem(item: TimelineItem): item is TimelineItem & NoteItem {
  return item.type === 'note';
}

/**
 * Handle NoteItem timeline items.
 * 
 * Field mapping:
 * - Title: "Note" (static)
 * - Line1: Description content (for standalone card rendering, e.g. search results)
 * - Icon: FeatherNotebookText
 * - Color: default (notes are neutral)
 * 
 * Note: In timeline view, the description may also be shown by the parent component,
 * but including it in line1 ensures the card renders meaningfully in search context.
 */
export function handleNoteItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isNoteItem(item)) {
    throw new Error('Item is not a NoteItem');
  }

  const Icon = getTimelineIcon('note');

  const IconComponent = Icon ? <Icon /> : undefined;

  if (options.variant === 'row') {
    const excerpt = timelineNoteExcerpt(item.description);
    return {
      title: 'Note',
      rowSummary: excerpt || 'Note',
      rowContent: item.description?.trim() && excerpt
        ? <InlineMarkdown content={item.description.slice(0, 1000)} className={styles.note} />
        : 'Note',
      baseIcon: IconComponent,
      system: 'default',
      size: 'small',
      _item: item,
    };
  }

  if (options.variant === 'compact') {
    return {
      title: 'Note',
      baseIcon: IconComponent,
      system: 'default',
      size: options.size || 'small',
      actionButtons: options.actionButtons,
      children: item.description?.trim() ? (
        <div className="line-clamp-2 min-w-0 break-words">
          <MarkdownContent content={item.description} />
        </div>
      ) : undefined,
      _item: item,
    };
  }

  return {
    title: 'Note',
    line1: item.description || undefined,
    baseIcon: IconComponent,
    system: 'default',
    size: options.size || 'large',
    actionButtons: options.actionButtons,
    _item: item,
  };
}
