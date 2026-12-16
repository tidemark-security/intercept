import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Link2 } from 'lucide-react';
import type { NetworkTrafficItem } from '@/types/generated/models/NetworkTrafficItem';
import type { ObservableItem } from '@/types/generated/models/ObservableItem';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { getMaxMindRowFields } from '../MaxMindEnrichmentBlock';
import { asRecord, getNumber } from '../EnrichmentBlockShared';
import styles from './Compact.module.css';

export function Value({ value, children, className = styles.tech }: {
  value?: string | null; children?: ReactNode; className?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return <button type="button" title={`Copy ${value}`} className={`relative max-w-full text-left hover:underline ${className}`}
    onClick={async event => {
      event.stopPropagation();
      if (!navigator.clipboard?.writeText) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        return;
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }}>
    {children ?? <QueueSearchText>{value}</QueueSearchText>}
    {copied && <Check aria-label="Copied" size={14} className="absolute right-0 top-0 bg-neutral-0" />}
  </button>;
}

export function Endpoints({ item }: { item: NetworkTrafficItem }) {
  const port = (value?: number | null) => <span className={styles.soft}>Port{' '}
    <span className={styles.signal}>{value ?? '—'}</span>
  </span>;
  // Shared grid tracks keep ports aligned when only one address wraps.
  return <div className={styles.endpoints}>
    <span className={styles.soft}>Source</span>
    <span className={styles.soft}>Destination</span>
    <div><Value value={item.source_ip} />{!item.source_ip && '—'}</div>
    <div><Value value={item.destination_ip} />{!item.destination_ip && '—'}</div>
    {port(item.source_port)}
    {port(item.destination_port)}
    <div className={styles.route}>
      <span className={styles.tech}>{item.protocol}</span>
      <ArrowRight size={16} aria-hidden />
    </div>
  </div>;
}

export function Observable({ item }: { item: ObservableItem }) {
  const value = item.observable_value || '';
  const ipv4 = item.observable_type === 'IP' && /^\d{1,3}(\.\d{1,3}){3}$/.test(value);
  const kind = ipv4 ? 'IPv4' : item.observable_type === 'IP' && value.includes(':') ? 'IPv6' : item.observable_type;
  const { country: code, asn } = getMaxMindRowFields(item, value);
  const hits = getNumber(asRecord(item.enrichments?.cross_case_observable)?.match_count);
  return <>
    <div className={styles.flow}>
      <span className={styles.soft}>{kind}</span>
      <Value value={value}>{ipv4 ? <>
        <span className={styles.signal}>{value.slice(0, value.lastIndexOf('.'))}</span>
        <strong>{value.slice(value.lastIndexOf('.'))}</strong>
      </> : undefined}</Value>
    </div>
    <div className={styles.metrics}>
      {code && <span className={styles.soft}>Country <span className={styles.signal}>{code}</span></span>}
      {asn != null && <span className={styles.soft}>ASN <span className={styles.signal}>{asn}</span></span>}
      {hits != null && <span className={styles.soft}>Lookup <span className={styles.signal}>{hits} {hits === 1 ? 'hit' : 'hits'}</span></span>}
    </div>
  </>;
}

export function Digest({ hash, algorithm }: { hash: string; algorithm?: string | null }) {
  return <>
    <div className={styles.flow}>
      {algorithm && <strong>{algorithm.toUpperCase()}</strong>}
      <span className={styles.soft}>{hash.length} characters</span>
    </div>
    <Value value={hash}>{hash.length > 16 ? <>
      <span className={styles.signal}>{hash.slice(0, 8)}</span>{hash.slice(8, -8)}
      <span className={styles.signal}>{hash.slice(-8)}</span>
    </> : undefined}</Value>
  </>;
}

export function WebAddress({ url }: { url: string }) {
  const parts = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(url);
  if (!parts) return <Value value={url} />;
  return <Value value={url}>
    <span className={styles.flow}>
      <Link2 size={16} aria-hidden />
      <span>{parts[1]}<span className={styles.signal}>{parts[2]}</span></span>
    </span>
    {parts[3] && <span className="mt-1 block">{parts[3]}</span>}
  </Value>;
}
