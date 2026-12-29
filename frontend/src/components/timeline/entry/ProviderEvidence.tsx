import { useState, type ReactNode } from 'react';
import { CircleAlert, Database } from 'lucide-react';
import { CountryCode } from '@/components/data-display/CountryCode';
import { asRecord, getString } from '@/components/timeline/EnrichmentBlockShared';
import { isDeletedItem } from '@/types/timeline';
import { toSafeHref } from '@/utils/safeUrl';
import { cn } from '@/utils/cn';
import type { TimelineEvidenceProps } from './types';
import shared from './Content.module.css';
import styles from './ProviderEvidence.module.css';

// These combinations already have a purpose-built summary in IdentityEvidence.
// This is an optimization only. Every source gets a disclosure, including new
// fields on a provider that already has a dedicated visualization.
const addresses = ['observable', 'network_traffic', 'system'];
const specialized = new Map<string, { name: string; types: string[] }>([
  ['maxmind', { name: 'MaxMind', types: addresses }],
  ['cross_case_observable', { name: 'Cross-case', types: addresses }],
  ['lookup', { name: 'Lookup', types: ['observable'] }],
  ['entra_id', { name: 'Entra ID', types: ['internal_actor'] }],
  ['ldap', { name: 'LDAP', types: ['internal_actor'] }],
  ['google_workspace', { name: 'Google Workspace', types: ['internal_actor'] }],
  ['servicenow', { name: 'ServiceNow', types: ['internal_actor', 'system'] }],
]);

function label(key: string) {
  const text = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const privateField = /password|passwd|secret|authorization|cookie|credential|private[_-]?key|api[_-]?key|(?:^|[_-])token$|(?:access|refresh|bearer|session)token$/i;
const credential = /:\/\/[^/\s]+@|[?&](?:[^&=]*(?:key|token|password|secret|signature)|sig)=|\bbearer\s+\S+|-----BEGIN .*PRIVATE KEY/i;

// Keep generic values inert. Mask sensitive fields before building either
// a preview or a nested record. Only ServiceNow opts into a record link.
function entries(value: unknown): [string, unknown][] {
  const source = value !== null && typeof value === 'object' ? value : { value };
  const field = getString(asRecord(source)?.field);
  return Object.entries(source).map(([key, child]) => {
    const hidden = privateField.test(key) || (field && privateField.test(field) && key !== 'field')
      || (typeof child === 'string' && credential.test(child));
    if (key === 'error' && child) return [key, 'Provider error'];
    return [key, hidden ? 'Hidden' : child];
  });
}

function scalar(key: string, value: unknown) {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && /(?:^|_)(country(_?iso)?(_?code)?|iso_code)$/i.test(key) && value.length === 2) return <CountryCode code={value} />;
  const text = String(value);
  return text.length > 4096 ? text.slice(0, 4096) + '…' : text;
}

const maxDepth = 8;
const pageSize = 20;
const expansionHint = 'Ctrl+click or ⌘+click to expand all branches';

// Bound a single recursive expansion across the whole subtree. Very large
// records still have their normal disclosures and Show more controls.
function expansionFor(value: unknown, depth: number) {
  const limits = new Map<unknown, number>();
  let remaining = 1000;
  function visit(node: unknown, level: number) {
    if (!remaining || level > maxDepth) return;
    const fields = entries(Array.isArray(node) ? node.slice(0, remaining) : node).slice(0, remaining);
    limits.set(node, fields.length);
    remaining -= fields.length;
    for (const [, child] of fields) {
      if (child !== null && typeof child === 'object') visit(child, level + 1);
    }
  }
  visit(value, depth);
  return limits;
}

interface FieldProps {
  value: unknown;
  depth?: number;
  provider?: string;
  expansion?: ReadonlyMap<unknown, number>;
}

function Disclosure({ title, value, depth = 0, provider, expansion }: FieldProps & { title: ReactNode }) {
  const [open, setOpen] = useState(expansion?.has(value) ?? false);
  const [tree, setTree] = useState(expansion);
  const [version, setVersion] = useState(0);
  return <details open={open} onToggle={event => {
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) setTree(undefined);
  }}>
    <summary title={expansionHint} onClick={event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setTree(expansionFor(value, depth));
      setOpen(true);
      // Reopen manually closed descendants even if this branch is already open.
      setVersion(previous => previous + 1);
    }}>{title}</summary>
    {open && <Fields key={version} value={value} depth={depth} provider={provider} expansion={tree} />}
  </details>;
}

function Fields({ value, depth = 0, provider, expansion }: FieldProps) {
  const [limit, setLimit] = useState(Math.max(pageSize, expansion?.get(value) ?? 0));
  const fields = entries(Array.isArray(value) ? value.slice(0, limit) : value);
  const count = Array.isArray(value) ? value.length : fields.length;
  if (!fields.length) return <p>No fields returned</p>;
  return <>
    <ul className={styles.fields}>
      {fields.slice(0, limit).map(([key, child]) => {
        const name = Array.isArray(value) ? String(Number(key) + 1) : label(key);
        if (child !== null && typeof child === 'object' && depth < maxDepth) {
          const title = <span>
            <span>{name}</span>
            {Array.isArray(child) && <span className="text-subtext-color">
              {child.length} {child.length === 1 ? 'entry' : 'entries'}
            </span>}
          </span>;
          return <li key={key}>
            <Disclosure title={title} value={child} depth={depth + 1} expansion={expansion} />
          </li>;
        }
        const href = provider === 'servicenow' && key === 'record_link' && toSafeHref(getString(child));
        const text = child !== null && typeof child === 'object' ? 'Nesting limit reached' : scalar(key, child);
        return <li key={key}>
          <dl>
            <dt>{name}</dt>
            <dd>{href ? <a href={href} className="underline" target="_blank" rel="noreferrer">Open record</a> : text}</dd>
          </dl>
        </li>;
      })}
    </ul>
    {limit < count && <button type="button" className="underline" onClick={() => setLimit(limit + pageSize)}>
      Show more ({count - limit} remaining)
    </button>}
  </>;
}

function preview(value: unknown) {
  if (Array.isArray(value)) return <span>{value.length} entries</span>;
  const fields = entries(value);
  const facts = fields.filter(([key, v]) =>
    v !== 'Hidden' && v != null && typeof v !== 'object' && !/error|command|script|url|link|^_/i.test(key)
    && key.length <= 30 && String(v).trim().length > 0 && String(v).length <= 64
  ).slice(0, 2);
  if (!facts.length) {
    const list = fields.find(([, v]) => Array.isArray(v));
    if (list && Array.isArray(list[1])) return <span>{label(list[0])} · {list[1].length} entries</span>;
    return <span>{fields.length ? `${fields.length} ${fields.length === 1 ? 'field' : 'fields'}` : 'No fields returned'}</span>;
  }
  return facts.map(([key, v]) => <span className={styles.fact} key={key}>{label(key)} <span>{scalar(key, v)}</span></span>);
}

export function SourceLabel({ name, title = name, failed, more = 0, hint = title }: {
  name: string; title?: string; failed?: boolean; more?: number; hint?: string;
}) {
  const Icon = failed ? CircleAlert : Database;
  return <span className={cn(shared.label, styles.source)} title={hint} aria-label={title}>
    <Icon className={failed ? styles.failure : undefined} aria-hidden />
    <span className={styles.name}>{name}</span>
    {more > 0 && <span>+{more}</span>}
  </span>;
}

export function ProviderEvidence({ item, size, children }: Pick<TimelineEvidenceProps, 'item' | 'size'> & { children: ReactNode }) {
  if (isDeletedItem(item) || !('enrichments' in item) || !item.enrichments) return children;
  const sources = Object.entries(item.enrichments).filter(([key]) => key !== 'system').map(([key, value]) => {
    const format = specialized.get(key);
    const payload = asRecord(value);
    const status = getString(payload?.status)?.toLowerCase();
    const failed = !!payload?.error || status === 'failed' || status === 'error';
    const outcome = failed ? 'Provider error' : status && ['skipped', 'not_found', 'ambiguous'].includes(status) ? label(status) : null;
    return { key, value, name: format?.name ?? label(key), failed, outcome,
      summarize: !!outcome || !format?.types.includes(item.type ?? '') };
  });
  const visible = size === 'full' ? sources : sources.filter(source => source.summarize);
  if (!visible.length) return children;
  if (size !== 'full') visible.sort((a, b) => Number(b.failed) - Number(a.failed));
  if (size === 'row') {
    const first = visible[0];
    const title = visible.map(s => [s.name, s.outcome].filter(Boolean).join(' · ')).join(', ');
    return <div className={styles.row}>
      <div className={styles.subject}>{children}</div>
      <SourceLabel name={first.name} title={title} failed={first.failed} more={visible.length - 1} />
    </div>;
  }
  const full = size === 'full';
  return <>{children}
    <div className={cn(styles.providers, full && styles.records)} role="group" aria-label="Enrichment sources">
      {(full ? visible : visible.slice(0, 2)).map(({ key, name, value, outcome, summarize, failed }) => {
        const title = <span className={styles.preview} key={key}>
          <SourceLabel name={full ? name + ' record' : name} failed={failed} hint={full ? expansionHint : undefined} />
          {outcome ?? (summarize && preview(value))}
        </span>;
        return full ? <Disclosure key={key} title={title} value={value} provider={key} />
          : title;
      })}
      {!full && visible.length > 2 && <span>+{visible.length - 2} more</span>}
    </div>
  </>;
}
