import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, Link2 } from 'lucide-react';
import type { NetworkTrafficItem } from '@/types/generated/models/NetworkTrafficItem';
import type { ObservableItem } from '@/types/generated/models/ObservableItem';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { formatBytes } from '../eventHandlers/networkTrafficHandler';
import { AddressEnrichment } from '../AddressEnrichment';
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
  function endpoint(label: string, address?: string | null, port?: number | null) {
    return <div className={styles.endpoint}>
      <span className={styles.soft}>{label}</span>
      <div className={styles.flow}>
        <Value value={address} />{!address && '—'}
        <span className={styles.soft}>Port <span className={styles.signal}>{port ?? '—'}</span></span>
      </div>
      <AddressEnrichment item={item} value={address} />
    </div>;
  }
  return <div className={styles.endpoints}>
    {endpoint('Source', item.source_ip, item.source_port)}
    <span className={styles.route}>{item.protocol}<ArrowRight size={16} aria-hidden /></span>
    {endpoint('Destination', item.destination_ip, item.destination_port)}
    <div className={styles.transfer}>
      {item.bytes_sent != null && <span>Sent {formatBytes(item.bytes_sent)}</span>}
      {item.bytes_received != null && <span>Received {formatBytes(item.bytes_received)}</span>}
      {item.duration != null && <span>{item.duration} s</span>}
    </div>
  </div>;
}

export function Observable({ item }: { item: ObservableItem }) {
  const value = item.observable_value || '';
  const ipv4 = item.observable_type === 'IP' && /^\d{1,3}(\.\d{1,3}){3}$/.test(value);
  const kind = ipv4 ? 'IPv4' : item.observable_type === 'IP' && value.includes(':') ? 'IPv6' : item.observable_type;
  return <div className={styles.flow}>
    <span className={styles.soft}>{kind}</span>
    <Value value={value}>{ipv4 ? <>
      <span className={styles.signal}>{value.slice(0, value.lastIndexOf('.'))}</span>
      <strong>{value.slice(value.lastIndexOf('.'))}</strong>
    </> : undefined}</Value>
    <AddressEnrichment item={item} value={value} />
  </div>;
}

export function Digest({ hash, algorithm }: { hash: string; algorithm?: string | null }) {
  return <div className={styles.flow}>
    {algorithm && <strong>{algorithm.toUpperCase()}</strong>}
    <Value value={hash}>{hash.length > 16 ? <>
      <span className={styles.signal}>{hash.slice(0, 8)}</span>{hash.slice(8, -8)}
      <span className={styles.signal}>{hash.slice(-8)}</span>
    </> : undefined}</Value>
    <span className={styles.soft}>{hash.length} characters</span>
  </div>;
}

export function WebAddress({ url }: { url: string }) {
  const parts = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(url);
  if (!parts) return <Value value={url} />;
  return <Value value={url}>
    <span className={styles.flow}>
      <Link2 size={16} aria-hidden />
      <span className="min-w-0 flex-1">{parts[1]}<span className={styles.signal}>{parts[2]}</span>{parts[3]}</span>
    </span>
  </Value>;
}
