import { useId, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { Table } from '@tidemark-security/ux';
import { Badge } from '@/components/data-display/Badge';
import content from './entry/Content.module.css';
import { CountryCode } from '@/components/data-display/CountryCode';
import type { NetworkTrafficItem } from '@/types/generated/models/NetworkTrafficItem';
import { correlationFor } from './AddressEnrichment';
import { CorrelationMatches } from './CrossCaseObservableEnrichmentBlock';
import { CopyableInfoText, getNumber } from './EnrichmentBlockShared';
import { getMaxMindFields } from './MaxMindEnrichmentBlock';
import { isTimelineSurfaceClick } from './timelineDetail';
import styles from './NetworkTrafficTable.module.css';

function endpoint(item: NetworkTrafficItem, label: string, address?: string | null, port?: number | null) {
  const ip = address?.trim();
  const geo = ip ? getMaxMindFields(item, ip) : {};
  const correlation = ip ? correlationFor(item, ip) : null;
  const count = getNumber(correlation?.match_count);
  const matches = Array.isArray(correlation?.matches) ? correlation.matches : [];
  const days = getNumber(correlation?.max_lookback_days);
  return { label, ip, port, geo, count, matches, days };
}

type Columns = { location: boolean; network: boolean; signals: boolean; matches: boolean };

function EndpointRow({ data, columns }: { data: ReturnType<typeof endpoint>; columns: Columns }) {
  const { label, ip, port, geo, count, matches, days } = data;
  const [expanded, setExpanded] = useState(true);
  const detailsId = useId();
  const toggle = () => setExpanded(open => !open);
  const hasMatches = matches.length > 0;
  const hasLocation = geo.country || geo.location || geo.coordinates;
  const hasNetwork = geo.organization || geo.asn != null || geo.network || geo.domain || geo.connection;
  const endpointText = port == null ? ip : `${ip?.includes(':') ? '[' + ip + ']' : ip || '—'}:${port}`;
  const countText = count == null ? '—' : `${count} ${count === 1 ? 'match' : 'matches'}`;

  return <>
    <Table.Row className={styles.endpoint} onClick={event => {
      if (hasMatches && isTimelineSurfaceClick(event)) toggle();
    }}>
      <td>
        <div className={styles.address}>
          {hasMatches ? <button type="button" onClick={toggle} aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined} aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label.toLowerCase()} matches`}>
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button> : <span className="w-5 shrink-0" />}
          <div>
            <span className="text-subtext-color">{label}</span>
            {endpointText && <div className="font-mono"><CopyableInfoText value={endpointText} tone="primary" /></div>}
          </div>
        </div>
      </td>
      {columns.location && <td>{hasLocation && <div className={styles.field} title={geo.sources?.join(', ')}>
        <span className={styles.label}>Location</span>
        {geo.country && <CountryCode code={geo.country} />}
        {geo.location && <CopyableInfoText value={geo.location} tone="primary" />}
        {geo.coordinates && <CopyableInfoText value={geo.coordinates} tone="secondary" />}
      </div>}</td>}
      {columns.network && <td>{hasNetwork && <div className={styles.field}>
        <span className={styles.label}>Network</span>
        {geo.organization && <CopyableInfoText value={geo.organization} tone="primary" />}
        {geo.asn != null && <CopyableInfoText value={`AS${geo.asn}`} tone="secondary" />}
        {geo.network && <CopyableInfoText value={geo.network} tone="secondary" />}
        {geo.domain && <CopyableInfoText value={geo.domain} tone="secondary" />}
        {geo.connection && <CopyableInfoText value={geo.connection} tone="secondary" />}
      </div>}</td>}
      {columns.signals && <td>{!!geo.signals?.length && <div className={styles.field}>
        <span className={styles.label}>Signals</span>
        {geo.signals.map(signal => <Badge key={signal} className={content.label} variant="neutral">{signal}</Badge>)}
      </div>}</td>}
      {columns.matches && <td><div className={styles.matches}>
        <div>
          <span>{countText}</span>
          {days != null && <div className="text-subtext-color">{days}d lookback</div>}
        </div>
        {ip && <a className="p-1 text-subtext-color hover:text-default-font" href={`/search?q=${encodeURIComponent(ip)}`}
          aria-label={`Live search for ${ip}`} title="Live search"><Search size={14} /></a>}
      </div></td>}
    </Table.Row>
    {hasMatches && expanded && <Table.Row id={detailsId} className={styles.children}>
      <td colSpan={1 + Object.values(columns).filter(Boolean).length}>
        <CorrelationMatches matches={matches} />
      </td>
    </Table.Row>}
  </>;
}

export function NetworkTrafficTable({ item }: { item: NetworkTrafficItem }) {
  const endpoints = [
    endpoint(item, 'Source', item.source_ip, item.source_port),
    endpoint(item, 'Destination', item.destination_ip, item.destination_port),
  ].filter(data => data.ip || data.port != null);
  if (!endpoints.length) return null;
  const columns = {
    location: endpoints.some(({ geo }) => geo.country || geo.location || geo.coordinates),
    network: endpoints.some(({ geo }) => geo.organization || geo.asn != null || geo.network || geo.domain || geo.connection),
    signals: endpoints.some(({ geo }) => geo.signals?.length),
    matches: endpoints.some(({ count, matches }) => count != null || matches.length),
  };
  if (!Object.values(columns).some(Boolean)) {
    return <Table aria-label="Network endpoints" className={styles.table} header={
      <Table.HeaderRow>
        <Table.HeaderCell scope="col">Endpoint</Table.HeaderCell>
        <Table.HeaderCell scope="col">Address</Table.HeaderCell>
        <Table.HeaderCell data-align="end" scope="col">Port</Table.HeaderCell>
      </Table.HeaderRow>
    }>
      {endpoints.map(({ label, ip, port }) => <Table.Row key={label} className={styles.plain}>
        <td>{label}</td>
        <td>{ip ? <CopyableInfoText value={ip} tone="primary" /> : '—'}</td>
        <td>{port ?? '—'}</td>
      </Table.Row>)}
    </Table>;
  }
  return <Table aria-label="Network endpoints" className={styles.table} header={
    <Table.HeaderRow>
      <Table.HeaderCell scope="col">Endpoint</Table.HeaderCell>
      {columns.location && <Table.HeaderCell scope="col">Location</Table.HeaderCell>}
      {columns.network && <Table.HeaderCell scope="col">Network</Table.HeaderCell>}
      {columns.signals && <Table.HeaderCell scope="col" style={{width: "15%"}}>Signals</Table.HeaderCell>}
      {columns.matches && <Table.HeaderCell data-align="end" scope="col">Matches</Table.HeaderCell>}
    </Table.HeaderRow>
  }>
    {endpoints.map(data => <EndpointRow key={data.label} data={data} columns={columns} />)}
  </Table>;
}
