import { ArrowRight, File } from 'lucide-react';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import type { ProcessTreeNode } from '@/types/generated/models/ProcessTreeNode';
import { cn } from '@/utils/cn';
import { indexProcesses } from '../processTreeRows';
import styles from './Row.module.css';

export function Digest({ value }: { value: string }) {
  if (value.length <= 24) return <span className={styles.mono}><QueueSearchText>{value}</QueueSearchText></span>;
  return (
    <span className={styles.mono} title={value}>
      <QueueSearchText>
        <span className={styles.digest}>{value.slice(0, 8)}</span>
        {value.slice(8, 12)}…{value.slice(-8, -4)}
        <span className={styles.digest}>{value.slice(-4)}</span>
      </QueueSearchText>
    </span>
  );
}

export function Address({ value }: { value: string }) {
  const split = value.lastIndexOf('@');
  if (split < 0) return <span className={styles.cut} title={value}><QueueSearchText>{value}</QueueSearchText></span>;
  return (
    <span className={styles.cut} title={value}>
      <QueueSearchText>{value.slice(0, split + 1)}<span className={styles.accent}>{value.slice(split + 1)}</span></QueueSearchText>
    </span>
  );
}

export function ProcessPath({ processes }: { processes: ProcessTreeNode[] }) {
  const { byId, byParent } = indexProcesses(processes);
  const focus = processes.find(node => node.is_alert_source) ?? processes[0];
  if (!focus) return null;
  // Follow one branch only. A malformed parent loop must never stall the table.
  const seen = new Set([focus.id]);
  const ancestors: ProcessTreeNode[] = [];
  let parent = focus.parent_id && byId.get(focus.parent_id);
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id);
    ancestors.push(parent);
    parent = parent.parent_id && byId.get(parent.parent_id);
  }
  const child = byParent.get(focus.id)?.find(node => !seen.has(node.id));
  const nodeLabel = (node: ProcessTreeNode) => (
    <span className={cn(styles.node, node.is_alert_source && styles.source)}
      title={`${node.process_name} · PID ${node.process_id}`}>
      <File /><span className={styles.cut}><QueueSearchText>{node.process_name}</QueueSearchText></span>
      {node.is_alert_source && <span className="sr-only"> (alert source)</span>}
    </span>
  );

  return (
    <>
      {ancestors.length > 3 && <span title={ancestors.slice(3).reverse().map(node => node.process_name).join(' → ')}>…</span>}
      {ancestors.slice(0, 3).reverse().map(node => (
        <span key={node.id} className={styles.branch}>{nodeLabel(node)}<ArrowRight /></span>
      ))}
      {nodeLabel(focus)}
      {child && <span className={styles.child}><ArrowRight />{nodeLabel(child)}</span>}
    </>
  );
}
