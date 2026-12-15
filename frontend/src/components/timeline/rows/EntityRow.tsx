import type { ReactNode } from 'react';
import { Priority, State } from '@tidemark-security/ux';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import type { Priority as PriorityValue } from '@/types/generated/models/Priority';
import { priorityToUIPriority, type UIState } from '@/utils/statusHelpers';
import styles from './Row.module.css';

interface EntityRowProps {
  kind: 'alert' | 'case' | 'task';
  title?: string | null;
  identifier?: string;
  priority?: PriorityValue | null;
  state?: UIState;
  children?: ReactNode;
}

// Empty grid cells keep titles, states and references aligned across entity types.
export function EntityRow({ kind, title, identifier, priority, state, children }: EntityRowProps) {
  return (
    <div className={styles.entity}>
      <div>{priority && <Priority priority={priorityToUIPriority(priority)} size="mini" title={priority} />}</div>
      <div className={styles.name}>
        <span className={styles.primary} title={title || undefined}>
          <QueueSearchText>{title || `Untitled ${kind}`}</QueueSearchText>
        </span>
        {children}
      </div>
      <div>{state && <State state={state} className="w-full" />}</div>
      <div className={styles.reference}>
        {identifier && (
          <a href={`/${kind}s/${encodeURIComponent(identifier)}`}>
            <QueueSearchText>{identifier}</QueueSearchText>
          </a>
        )}
      </div>
    </div>
  );
}
