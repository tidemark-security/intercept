import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/buttons/Button';
import { QuickTerminal, type QuickTerminalProps } from '@/components/forms/QuickTerminal';

interface InlineReplyTerminalProps extends QuickTerminalProps {
  parentLabel: string;
  focusRequest: number;
  onCancel: () => void;
}

export function InlineReplyTerminal({ parentLabel, focusRequest, onCancel, ...terminal }: InlineReplyTerminalProps) {
  const region = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    // Row actions close a menu that also manages focus. Focus after its dismissal.
    const frame = requestAnimationFrame(() => {
      region.current?.querySelector('textarea')?.focus({ preventScroll: true });
      region.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  return (
    <section ref={region} aria-label={`Reply to ${parentLabel} thread`}
      className="my-2 scroll-my-4 flex min-w-0 flex-col gap-2 border-l-2 border-solid border-brand-primary bg-neutral-100/40 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption-bold text-default-font">Reply to {parentLabel} thread</span>
        <Button variant="neutral-tertiary" size="small" icon={<X />} title="Cancel reply (Esc)" onClick={onCancel}>Cancel</Button>
      </div>
      <QuickTerminal
        {...terminal}
        enableGlobalSlashFocus
        availableItemTypes={['note', 'attachment', 'link', 'observable', 'system', 'actor', 'email', 'network_traffic', 'process', 'process_tree', 'ai_agent', 'registry_change', 'ttp']}
      />
    </section>
  );
}
