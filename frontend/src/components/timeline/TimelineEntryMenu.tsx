import { useRef, type ReactNode } from 'react';
import { MessageSquare, MoreHorizontal } from 'lucide-react';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import { IconButton } from '@/components/buttons/IconButton';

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
