import { useRef, type ReactNode } from 'react';
import { MessageSquare, MoreHorizontal, RefreshCw } from 'lucide-react';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import { IconButton } from '@/components/buttons/IconButton';
import type { EnrichmentAction } from './entry/useEnrichmentAction';

export function EnrichmentMenuItem({ action }: { action?: EnrichmentAction }) {
  if (!action) return null;
  return <DropdownMenu.DropdownItem icon={<RefreshCw />}
    label={action.label === 'Retry' ? 'Retry enrichment' : 'Refresh enrichment'}
    disabled={action.busy} onSelect={action.run} />;
}

export function TimelineEntryMenu({ label, children, onReply, replyLabel = 'Reply' }: {
  label: string;
  children: ReactNode;
  onReply?: () => void;
  replyLabel?: string;
}) {
  const openingReply = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton size="small" variant="neutral-tertiary" icon={<MoreHorizontal />} aria-label={label} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} onCloseAutoFocus={event => {
        if (openingReply.current) event.preventDefault();
        openingReply.current = false;
      }}>
        {onReply && <DropdownMenu.DropdownItem label={replyLabel} icon={<MessageSquare />} onSelect={() => {
          openingReply.current = true;
          onReply();
        }} />}
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
