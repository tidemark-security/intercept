import { useId, useState, type MouseEvent, type ReactNode } from 'react';
import { TimestampLabel, TimestampPopover } from '@/components/data-display/TimestampPopover';
import { ChevronDown, ChevronUp, CircleAlert, Flag, Highlighter, LoaderCircle, RefreshCw, Trash2 } from 'lucide-react';
import { Button, IconButton } from '@tidemark-security/ux';
import { InlineMarkdown } from '@/components/data-display/InlineMarkdown';
import MarkdownContent from '@/components/data-display/MarkdownContent';
import { TimelineTypeIcon } from '@/components/data-display/TimelineItemAppearance';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import { TimelineAccent, characteristicClass } from '@/components/timeline/TimelineAccent';
import { createTimelineCard, hasHandler, type CardConfig } from '@/components/timeline/TimelineCardFactory';
import { TimelineFullscreenButton, TimelinePreviewProvider, useTimelinePreviews } from '@/components/timeline/TimelineFullscreenAction';
import { TimelineTags } from '@/components/timeline/TimelineTags';
import { ResolvedLinkButtons } from '@/components/timeline/linkUtils';
import { getTimelineItemSortValue } from '@/utils/timelineHelpers';
import { getItemTimestamps, getNoteActivity } from '../timelineItemMetadata';
import { readTimelineDetail, storeTimelineDetail, isTimelineSurfaceClick, timelineItemAuthor } from '@/components/timeline/timelineDetail';
import { isTimelineItemEnrichmentActive, isTimelineItemEnrichmentFailed } from '@/components/timeline/timelineUtils';
import { isDeletedItem, isTaskItem, type TimelineItem } from '@/types/timeline';
import { cn } from '@/utils/cn';
import { getTimelineItemIcon, getTimelineItemLabel } from '@/utils/timelineMapping';
import { ProviderEvidence } from './ProviderEvidence';
import { IdentityEvidence } from './IdentityEvidence';
import { TechnicalEvidence } from './TechnicalEvidence';
import { WorkflowSessionExport } from './WorkflowSession';
import { WorkflowEvidence } from './WorkflowEvidence';
import type { EnrichmentAction } from './useEnrichmentAction';
import type { TimelineEvidenceProps } from './types';
import styles from './TimelineEntryCard.module.css';

function Evidence(props: TimelineEvidenceProps) {
  switch (props.item.type) {
    case 'system': case 'observable': case 'network_traffic':
    case 'internal_actor': case 'external_actor': case 'threat_actor':
      return <IdentityEvidence {...props} />;
    case 'ai_agent': case 'ai_agent_session': case 'alert': case 'case': case 'task': case '_deleted':
      return <WorkflowEvidence {...props} />;
    default:
      return <TechnicalEvidence {...props} />;
  }
}

function Attribution({ item, sortBy, embed }: Pick<Props, 'item' | 'sortBy' | 'embed'>) {
  const timestamp = getTimelineItemSortValue(item, sortBy);
  const author = timelineItemAuthor(item);
  if (embed?.previewLabelId) {
    return <span className={cn(styles.meta, styles.stamp, 'font-mono tabular-nums')}>
      <TimestampLabel value={timestamp} />
    </span>;
  }
  return <div data-timeline-attribution className={cn(styles.meta, embed?.controlsClassName)}>
    <span className={styles.author} title={item.audit?.edited ? author + ' (edited)' : author}>{author}{item.audit?.edited && <span className={styles.edited}> (edited)</span>}</span>
    <TimestampPopover value={timestamp} label="item metadata" className={styles.stamp}
      author={item.audit?.edited ? author + ' (edited)' : author} itemId={item.id}
      timestamps={getItemTimestamps(item)} />
  </div>;
}

function Footer({ item, children }: { item: TimelineItem; children: ReactNode }) {
  const previews = useTimelinePreviews();
  if (isDeletedItem(item)) return null;
  const linked = 'entity_tags' in item && Array.isArray(item.entity_tags) ? item.entity_tags : [];
  const tags = [...new Map([...(item.tags ?? []), ...linked].map(tag => [tag.trim().toLowerCase(), tag.trim()])).values()].filter(Boolean);
  return <div data-timeline-description className={styles.bottom}>
    {!!tags.length && <TimelineTags tags={tags} />}
    <div className={styles.links}>{children}<WorkflowSessionExport item={item} /><TimelineFullscreenButton previews={previews} /></div>
  </div>;
}

interface Props extends Omit<TimelineEvidenceProps, 'config'> {
  entityId: number | null;
  entityType: 'case' | 'alert' | 'task';
  sortBy?: 'timestamp' | 'created_at';
  resolveLinkTemplates: boolean;
  onFlag?: () => void;
  onHighlight?: () => void;
  menu?: ReactNode;
  enrichment?: EnrichmentAction;
  linkedControl?: ReactNode;
  storageKey?: string | null;
  linkedSource?: boolean;
  threadRole?: 'parent' | 'reply';
  /** The host controls density and interaction, while the card owns all entity rendering. */
  embed?: {
    className?: string;
    controlsClassName?: string;
    previewLabelId?: string;
    layout?: (header: ReactNode, body: ReactNode) => ReactNode;
  };
}

export function TimelineEntryCard({
  item, size, entityId, entityType, sortBy, resolveLinkTemplates, onFlag, onHighlight,
  menu, enrichment, linkedControl, storageKey = null, linkedSource, threadRole, embed,
}: Props) {
  const [expanded, setExpanded] = useState(() => size === 'compact' &&
    readTimelineDetail(storageKey, ['compact', 'full'], 'compact') === 'full');
  const bodyId = useId();
  const canToggle = !embed && size !== 'full';
  const detail = canToggle && expanded ? 'full' : size;
  const row = detail === 'row';
  const full = detail === 'full';
  const deleted = isDeletedItem(item);
  const activity = getNoteActivity(item);
  const label = deleted ? 'Deleted item' : activity?.label ?? getTimelineItemLabel(item.type || 'note');
  const Icon = deleted ? Trash2 : activity?.icon ?? getTimelineItemIcon(item.type || 'note');
  const config: CardConfig = hasHandler(item.type || '') && !deleted
    ? createTimelineCard(item, { variant: detail, size: full ? 'x-large' : 'small', multiline: true,
      alertId: entityId, entityType, resolveLinkTemplates })
    : { actionButtons: resolveLinkTemplates && !deleted && !row && <ResolvedLinkButtons item={{ ...item }} entityType={entityType} /> };
  const description = !deleted && item.type !== 'note' && item.description?.trim() ? item.description : null;
  const emailPreview = !full && item.type === 'email';
  const toggle = () => {
    if (size === 'compact') storeTimelineDetail(storageKey, expanded ? 'compact' : 'full');
    setExpanded(!expanded);
  };
  const toggleSurface = (event: MouseEvent<HTMLElement>) => {
    if (isTimelineSurfaceClick(event)) toggle();
  };
  const expandLabel = `${expanded ? 'Collapse' : 'Expand'} ${label} details`;
  const due = isTaskItem(item) && item.status !== 'DONE' && !!config.accentText;
  const active = isTimelineItemEnrichmentActive(item);
  const failed = !deleted && isTimelineItemEnrichmentFailed(item);
  const evidence = <div id={bodyId} data-evidence className={styles.evidence}>
    <ProviderEvidence item={item} size={detail}>
      <Evidence item={item} size={detail} config={config} />
    </ProviderEvidence>
  </div>;
  const accent = characteristicClass(config.system);
  const header = <div data-timeline-header id={embed?.previewLabelId} className={cn(styles.header, row && styles.rowHeader, full && styles.fullHeader)}
    data-toggle={canToggle && expanded || undefined} onClick={canToggle && expanded ? toggleSurface : undefined}>
    <div className={styles.type} data-due={due || undefined}>
      <TimelineTypeIcon icon={<Icon />} plain flagged={item.flagged} highlighted={item.highlighted}
        reply={threadRole === 'reply'} parent={threadRole === 'parent'} />
      <strong className="font-heading-3" title={label}>{linkedSource && 'Linked · '}{label}</strong>
      <TimelineAccent config={config} showLabel={due} />
      {(active || failed) && <span className={cn(styles.enrichment, failed && styles.failure)}
        title={failed ? 'Enrichment failed' : 'Enrichment in progress'}>
        {failed ? <CircleAlert size={15} aria-label="Enrichment failed" /> :
          <LoaderCircle size={15} className="motion-safe:animate-spin" aria-label="Enrichment in progress" />}
        {!row && <span>{failed ? 'Enrichment failed' : 'Enriching'}</span>}
      </span>}
    </div>
    {row && evidence}
    <Attribution item={item} sortBy={sortBy} embed={embed} />
    {(canToggle || menu || onFlag || onHighlight) && <div className={cn(styles.actions, embed?.controlsClassName)} role="group" aria-label="Item actions">
      {onFlag && <IconButton size="small" variant="neutral-tertiary" icon={<Flag className={item.flagged ? appearance.flagMarker : undefined} />}
        aria-label={item.flagged ? 'Unflag' : 'Flag'} title={item.flagged ? 'Unflag' : 'Flag'} aria-pressed={!!item.flagged} onClick={onFlag} />}
      {onHighlight && <IconButton size="small" variant="neutral-tertiary" icon={<Highlighter className={item.highlighted ? appearance.highlightMarker : undefined} />}
        aria-label={item.highlighted ? 'Remove highlight' : 'Highlight'} title={item.highlighted ? 'Remove highlight' : 'Highlight'}
        aria-pressed={!!item.highlighted} onClick={onHighlight} />}
      {menu}
      {canToggle && <IconButton size="small" variant="neutral-tertiary" icon={expanded ? <ChevronUp /> : <ChevronDown />}
        aria-label={expandLabel} title={expandLabel} aria-expanded={expanded} aria-controls={bodyId} onClick={toggle} />}
    </div>}
  </div>;
  const body = !row && <div className={cn(styles.content, full && styles.full)}>
    {evidence}
    {description && <div aria-label="Item note" className={cn(styles.note, emailPreview && styles.emailPreview)}>
      {full ? <MarkdownContent content={description} /> :
        <InlineMarkdown className="line-clamp-2" plainText={emailPreview}
          content={description.slice(0, 1000)} />}
    </div>}
    <Footer item={item}>
      {linkedControl}
      {full && enrichment && <Button size="small" variant="neutral-tertiary" disabled={enrichment.busy}
        icon={<RefreshCw className={enrichment.busy ? 'motion-safe:animate-spin' : undefined} />}
        onClick={enrichment.run}>{enrichment.label}</Button>}
      {config.actionButtons}
    </Footer>
  </div>;
  return <TimelinePreviewProvider>
    <article aria-label={label} data-timeline-card data-size={detail} data-source-size={size}
      data-accent={accent ? config.system : undefined} data-toggle={canToggle && !full || undefined}
      className={cn(styles.card, accent, embed?.className)}
      onClick={canToggle && !full ? toggleSurface : undefined}>
      {embed?.layout ? embed.layout(header, body) : <>{header}{body}</>}
    </article>
  </TimelinePreviewProvider>;
}
