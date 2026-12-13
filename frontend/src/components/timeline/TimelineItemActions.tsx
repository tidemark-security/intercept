import { Fragment, type ReactNode } from 'react';
import { Button, IconButton, DropdownMenu } from '@tidemark-security/ux';
import { Flag, Highlighter, MessageSquare, MoreHorizontal, Pencil, Trash } from 'lucide-react';
import { cn } from '@/utils/cn';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import styles from './TimelineCard.module.css';

interface Props {
  onReply?: () => void;
  replyOnThread?: boolean;
  onFlag?: () => void;
  onHighlight?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  flagged?: boolean;
  highlighted?: boolean;
  group?: boolean;
  detailToggle?: ReactNode;
}

export function TimelineItemActions({ onReply, replyOnThread, onFlag, onHighlight, onEdit, onDelete, flagged, highlighted, group, detailToggle }: Props) {
  const replyLabel = replyOnThread && onReply ? 'Reply on thread' : 'Reply';
  const commands = [
    { label: flagged ? 'Unflag' : 'Flag', icon: Flag, run: onFlag, pressed: flagged, color: flagged && appearance.flagMarker },
    { label: highlighted ? 'Remove highlight' : 'Highlight', icon: Highlighter, run: onHighlight, pressed: highlighted, color: highlighted && appearance.highlightMarker },
    { label: 'Edit', icon: Pencil, run: onEdit },
    { label: 'Delete', icon: Trash, run: onDelete },
  ].filter(command => !group || command.run);
  if (!onReply && !commands.length) return null;

  return <div className={cn(styles.actions, !!detailToggle && 'self-start')} role="group" aria-label={group ? 'Group actions' : 'Item actions'} onClick={event => event.stopPropagation()}>
    {!group && <Button disabled={!onReply} className={styles.reply} size="small" variant="neutral-tertiary" icon={<MessageSquare />} aria-label={replyLabel} title={replyLabel} onClick={onReply}>
      <span className={styles.replyLabel}>{replyLabel}</span>
    </Button>}
    {commands.length > 0 && <>
      <div className={styles.direct}>
        {commands.map(({ label, icon: Icon, pressed, color, run }) => {
          const name = group ? label + ' group' : label;
          return <IconButton key={Icon.displayName} size="small" variant="neutral-tertiary" aria-label={name} title={name}
            disabled={!run} aria-pressed={pressed} icon={<Icon className={cn(color)} />} onClick={run} />;
        })}
      </div>
      <div className={styles.more}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild><IconButton size="small" variant="neutral-tertiary" icon={<MoreHorizontal />} aria-label="More item actions" /></DropdownMenu.Trigger>
          <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8}>
            {commands.map(({ label, icon: Icon, color, run }) => (
              <Fragment key={Icon.displayName}>
                {Icon === Trash && commands.length > 1 && <DropdownMenu.DropdownDivider />}
                <DropdownMenu.DropdownItem label={label} icon={<Icon className={cn(color)} />}
                  className="data-[disabled]:cursor-default data-[disabled]:opacity-50" disabled={!run} onSelect={run} />
              </Fragment>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    </>}
    {detailToggle}
  </div>;
}
