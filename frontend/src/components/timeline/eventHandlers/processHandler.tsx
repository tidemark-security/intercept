import { cn } from '@/utils/cn';
import { CopyableInfoText } from '../EnrichmentBlockShared';
import { ProcessCommandLine } from '../ProcessCommandLine';
import styles from '../rows/Row.module.css';
import type { TimelineItem } from '@/types/timeline';
import type { ProcessItem } from '@/types/generated/models/ProcessItem';
import { getTimelineIcon } from '@/utils/timelineIcons';

import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

import { Hash, SquareTerminal, Terminal, User } from 'lucide-react';

export function isProcessItem(item: TimelineItem): item is TimelineItem & ProcessItem {
  return item.type === 'process';
}

export function processArguments(item: ProcessItem) {
  const command = item.command_line?.trim();
  const name = item.process_name;
  if (!command || !name) return command;
  for (const executable of [name, `"${name}"`]) {
    if (command === executable) return '';
    if (command.startsWith(executable) && /\s/.test(command.charAt(executable.length))) {
      return command.slice(executable.length).trimStart();
    }
  }
  return command;
}

export function renderProcessArguments(args: string, accent: string) {
  return <>{args.slice(0, 512).split(/(\s+)/).map((token, index) =>
    token.startsWith('-') ? <span key={index} className={accent}>{token}</span> : token)}{args.length > 512 && '…'}</>;
}

function processDetails(item: ProcessItem) {
  const fields = [
    { label: 'PID', value: item.process_id },
    { label: 'Parent PID', value: item.parent_process_id },
    { label: 'Account', value: item.user_account, wide: true },
    { label: 'Exit code', value: item.exit_code },
    { label: 'Duration', value: item.duration == null ? undefined : `${item.duration} s` },
  ].filter(field => field.value != null && field.value !== '');
  if (!fields.length && !item.command_line) return null;
  return <div className="flex w-full min-w-0 flex-col gap-2">
    {fields.length > 0 && <dl aria-label="Process execution" className={fields.length === 1 ? 'flex' : 'flex flex-wrap gap-x-4 gap-y-2 border border-neutral-border px-2 py-1.5'}>
      {fields.map(({ label, value, wide }) => (
        <div key={label} className={cn('min-w-0 only:flex only:items-center only:gap-2', wide ? 'flex-[2_1_12rem]' : 'flex-[1_1_5rem]')}>
          <dt className="text-caption text-subtext-color">{label}</dt>
          <dd className="min-w-0 tabular-nums"><CopyableInfoText value={String(value)} tone="primary" /></dd>
        </div>
      ))}
    </dl>}
    {item.command_line && <ProcessCommandLine command={item.command_line} />}
  </div>;
}

export function handleProcessItem(
  item: TimelineItem,
  options: CardFactoryOptions
): CardConfig {
  if (!isProcessItem(item)) {
    throw new Error('Item is not a ProcessItem');
  }

  const name = item.process_name || 'Process';
  const pid = item.process_id == null ? undefined : `PID: ${item.process_id}`;
  if (options.variant === 'row') {
    const args = processArguments(item);
    return {
      rowSummary: [name, pid].filter(Boolean).join(' · '),
      rowContent: (
        <>
          <SquareTerminal className={styles.accent} />
          <span className={styles.executable} title={name}>{name}</span>
          {args && <span className={styles.mono} title={item.command_line ?? undefined}>
            {renderProcessArguments(args, styles.accent)}
          </span>}
          {pid && <span className={styles.trailing}>{pid}</span>}
        </>
      ),
    };
  }

  const compact = options.variant === 'compact';
  const Icon = getTimelineIcon('process');
  const base: CardConfig = {
    title: name,
    disableCopyTargets: ['title', 'line2'],
    baseIcon: Icon ? <Icon /> : undefined,
    system: 'default',
    size: options.size || (compact ? 'small' : 'large'),
    actionButtons: options.actionButtons,
    _item: item,
  };
  if (!compact && options.size !== 'medium' && options.size !== 'small') {
    return { ...base, children: processDetails(item) };
  }

  // Embedded previews and search snippets consume the individual card lines.
  return {
    ...base,
    line1: pid,
    line1Icon: pid ? <Hash /> : undefined,
    line2: item.command_line ? <code>{item.command_line}</code> : undefined,
    line2Icon: item.command_line ? <Terminal /> : undefined,
    line3: !compact && item.user_account ? `User: ${item.user_account}` : undefined,
    line3Icon: !compact && item.user_account ? <User /> : undefined,
    metadataItems: compact ? undefined : [
      { key: 'parent', label: 'Parent PID', value: item.parent_process_id },
      { key: 'exit', label: 'Exit code', value: item.exit_code },
      { key: 'duration', label: 'Duration', value: item.duration == null ? undefined : `${item.duration} s` },
    ],
  };
}
