import { ProcessPath } from '../rows/Evidence';
import { GitFork, Monitor } from 'lucide-react';
import { isProcessTreeItem, type TimelineItem } from '@/types/timeline';
import { getProcessTreeSummary, ProcessTreeSnapshot } from '../ProcessTreeSnapshot';
import type { CardConfig, CardFactoryOptions } from '../TimelineCardFactory';

export function handleProcessTreeItem(item: TimelineItem, options: CardFactoryOptions): CardConfig {
  if (!isProcessTreeItem(item)) {
    throw new Error('Item is not a ProcessTreeItem');
  }

  if (options.variant === 'row') {
    return {
      title: 'Process Tree',
      rowContent: item.processes.length ? <ProcessPath processes={item.processes} /> : undefined,
      rowSummary: getProcessTreeSummary(item.processes, item.hostname),
      baseIcon: <GitFork />,
      system: 'default',
      size: 'small',
      _item: item,
    };
  }

  const count = item.processes.length;
  const malicious = item.processes.filter((process) => process.verdict === 'malicious').length;
  const summary = `${count} ${count === 1 ? 'process' : 'processes'}`;
  const source = item.processes.find(process => process.is_alert_source);
  return {
    title: 'Process Tree',
    line1: item.hostname || undefined,
    line1Icon: item.hostname ? <Monitor /> : undefined,
    line2: [summary, malicious ? `${malicious} malicious` : null, source && `Alert source: ${source.process_name}`].filter(Boolean).join(' · '),
    baseIcon: <GitFork />,
    system: 'default',
    size: options.size || (options.variant === 'compact' ? 'small' : 'x-large'),
    actionButtons: options.actionButtons,
    children: (
      <ProcessTreeSnapshot processes={item.processes} hostname={item.hostname} timestamp={item.timestamp} variant={options.variant} multiline={options.multiline} />
    ),
    _item: item,
  };
}
