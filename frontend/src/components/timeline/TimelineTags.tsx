import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Tag } from '@/components/data-display/Tag';
import { cn } from '@/utils/cn';

const disclosureStyle = 'flex-none whitespace-nowrap text-caption text-subtext-color underline';

export function TimelineTags({ tags }: { tags: string[] }) {
  const id = useId();
  const row = useRef<HTMLDivElement>(null);
  const measureLabel = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(tags.length);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const container = row.current;
    const label = measureLabel.current;
    if (!container || !label || expanded) return;
    const chips = Array.from(container.querySelectorAll<HTMLElement>('[data-chip]'));
    function fit() {
      if (!container || !label) return;
      const width = container.getBoundingClientRect().width;
      if (!width) return;
      const gap = parseFloat(getComputedStyle(container).columnGap) || 0;
      const widths = chips.map(chip => chip.getBoundingClientRect().width);
      let used = widths.reduce((sum, width) => sum + width + gap, -gap);
      let count = widths.length;
      if (used > width) {
        while (count > 0) {
          count--;
          used -= widths[count] + gap;
          label.textContent = '+' + (widths.length - count) + ' more';
          if (used + gap + label.getBoundingClientRect().width <= width) break;
        }
      }
      setVisible(count);
      if (count === widths.length) setExpanded(false);
    }
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(container);
    chips.forEach(chip => observer?.observe(chip));
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [tags, expanded]);

  return <div ref={row} className="relative flex w-full min-w-0 flex-wrap items-center gap-1.5 overflow-clip" role="group" aria-label="Tags">
    <span id={id} className="contents">
      {tags.map((tag, index) => <Tag key={tag + index} tagText={tag} p="0" data-chip
        className={cn('w-max flex-none whitespace-nowrap', expanded && 'h-auto min-h-6 max-w-full whitespace-normal [overflow-wrap:anywhere]', !expanded && index >= visible && 'invisible absolute left-0 top-0')} />)}
    </span>
    <span aria-hidden ref={measureLabel} className={cn(disclosureStyle, 'invisible absolute left-0 top-0')} />
    {visible < tags.length && <button type="button" aria-expanded={expanded} aria-controls={id} className={disclosureStyle}
      onClick={event => { event.stopPropagation(); setExpanded(!expanded); }}>
      {expanded ? 'Show fewer' : '+' + (tags.length - visible) + ' more'}
    </button>}
  </div>;
}
