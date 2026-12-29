import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import type { NoteItem } from '@/types/generated/models/NoteItem';
import type { AttachmentItem } from '@/types/generated/models/AttachmentItem';
import type { RecursiveTimelineItem, TimelineItem } from '@/types/timeline';

import { renderWithProviders } from '../../../tests/test-utils';
import '@/components/timeline/eventHandlers';
import { TimelineItemRenderer } from './TimelineItemRenderer';
import {
  getLinkedEntityCollapseKey,
  LINKED_ENTITY_COLLAPSE_STORAGE_KEY,
  loadLinkedEntityCollapseState,
  saveLinkedEntityCollapseState,
} from './linkedEntityCollapse';

const mutateMock = vi.fn();
const useResolvedLinkTemplatesMock = vi.hoisted(() => vi.fn(() => ({ data: [] as unknown[] })));

vi.mock('@/hooks/useEnqueueItemEnrichment', () => ({
  useEnqueueItemEnrichment: () => ({
    mutate: mutateMock,
    isPending: false,
    variables: undefined,
  }),
}));

vi.mock('@/hooks/useUserLinkTemplates', () => ({
  useResolvedLinkTemplates: useResolvedLinkTemplatesMock,
}));

describe('TimelineItemRenderer enrichments', () => {
  beforeEach(() => {
    mutateMock.mockReset();
    useResolvedLinkTemplatesMock.mockReturnValue({ data: [] });
    window.localStorage.clear();
  });

  it('shows the compact AI summary and reserves complete telemetry for Full', () => {
    const item: TimelineItem = {
      id: 'agent-command',
      type: 'ai_agent',
      activity: 'shell_command',
      harness: 'codex_cli',
      agent_name: 'Workspace assistant',
      tool_name: 'exec_command',
      command_line: 'git status --short',
      outcome: 'succeeded',
      exit_code: 0,
      endpoint: 'test-endpoint',
    };
    const { rerender } = renderWithProviders(
      <TimelineItemRenderer variant="compact" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getByText('Codex CLI')).toBeInTheDocument();
    expect(screen.getByText('Shell command')).toBeInTheDocument();
    expect(screen.getByText(/git status --short/)).toBeVisible();
    expect(screen.getByText('Workspace assistant · exec_command')).toBeVisible();
    expect(screen.queryByRole('button', { name: /expand AI agent/i })).not.toBeInTheDocument();
    expect(screen.queryByText('test-endpoint')).not.toBeInTheDocument();
    rerender(<TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />);
    expect(screen.getByText('test-endpoint')).toBeVisible();
    expect(screen.getByText('0')).toBeVisible();
  });

  it('renders a file event with incomplete attribution inside a reply', () => {
    const path = 'C:\\workspace\\intercept\\src\\main.py';
    const item: TimelineItem = {
      id: 'parent-note',
      type: 'note',
      description: 'Endpoint review',
      replies: {
        'agent-file': {
          id: 'agent-file',
          type: 'ai_agent',
          activity: 'file_read',
          file_path: path,
          outcome: 'failed',
        },
      },
    };
    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Unknown harness')).toBeVisible();
    expect(screen.getByText('File read')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Failed' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /AI agent activity/ })).not.toBeInTheDocument();
    expect(screen.getByText(path)).toBeVisible();
  });

  it('remembers compact detail independently for cards and replies on each timeline', () => {
    const first: TimelineItem = {
      id: 'first', type: 'note', description: 'Parent note',
      replies: { reply: { id: 'reply', type: 'note', description: 'Nested note' } },
    };
    const timeline = (entityId: number, variant: 'compact' | 'full' = 'compact') => (
      <TimelineItemRenderer item={first} index={0} total={1}
        entityId={entityId} entityType="case" variant={variant} />
    );
    const { rerender, unmount } = renderWithProviders(timeline(38));
    function toggle(note: string, expanded: boolean) {
      const card = screen.getByText(note).closest<HTMLElement>('[data-timeline-card]')!;
      return within(card).getByRole('button', { name: expanded ? 'Collapse item details' : 'Expand item details', expanded });
    }
    fireEvent.click(toggle('Nested note', false));
    expect(toggle('Parent note', false)).toBeVisible();
    expect(toggle('Nested note', true)).toBeVisible();
    rerender(timeline(38, 'full'));
    expect(screen.queryByRole('button', { name: /^(Expand|Collapse) item details$/ })).toBeNull();
    rerender(timeline(39));
    expect(screen.getAllByRole('button', { name: 'Expand item details' })).toHaveLength(2);
    unmount();
    renderWithProviders(timeline(38));
    expect(toggle('Nested note', true)).toBeVisible();
  });

  it('loads and saves linked entity collapse state in localStorage', () => {
    saveLinkedEntityCollapseState({ 'alert:123': true, 'task:TSK-0000042': false }, window.localStorage);

    expect(window.localStorage.getItem(LINKED_ENTITY_COLLAPSE_STORAGE_KEY)).toBe(
      JSON.stringify({ 'alert:123': true, 'task:TSK-0000042': false }),
    );
    expect(loadLinkedEntityCollapseState(window.localStorage)).toEqual({
      'alert:123': true,
      'task:TSK-0000042': false,
    });

    window.localStorage.setItem(LINKED_ENTITY_COLLAPSE_STORAGE_KEY, '{"alert:123":true,"noise":"bad"}');

    expect(loadLinkedEntityCollapseState(window.localStorage)).toEqual({ 'alert:123': true });
  });

  it('renders compact linked alert cards with summary fields and without rich details', () => {
    const item = {
      id: 'linked-alert-item',
      type: 'alert',
      alert_id: 123,
      created_by: 'System',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      title: 'Suspicious inbox rule',
      description: 'Investigation narrative',
      tags: ['mailbox', 'priority-review'],
      flagged: false,
      highlighted: false,
      replies: null,
      priority: 'HIGH',
      status: 'NEW',
      assignee: 'alice',
      source: 'Microsoft Defender',
      enrichments: {
        maxmind: {
          ip: '203.0.113.10',
        },
      },
    } as unknown as TimelineItem;
    const collapseKey = getLinkedEntityCollapseKey(item)!;

    const { rerender } = renderWithProviders(
      <TimelineItemRenderer
        variant="compact"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        linkedEntityCollapseState={{ [collapseKey]: true }}
        onLinkedEntityCollapseChange={vi.fn()}
      />
    );

    expect(screen.getByText('ALT-0000123')).toBeInTheDocument();
    expect(screen.getByText('Suspicious inbox rule')).toBeInTheDocument();
    const openAlertLink = screen.getByRole('link', { name: 'Open Alert' });
    expect(openAlertLink).toHaveAttribute('href', '/alerts/ALT-0000123');
    expect(screen.queryByRole('button', { name: 'Expand Alert Card' })).not.toBeInTheDocument();
    expect(screen.getByText('Investigation narrative')).toBeVisible();
    expect(screen.getByText('mailbox')).toBeVisible();
    expect(screen.queryByText('Microsoft Defender')).not.toBeInTheDocument();
    expect(screen.queryByText('MaxMind Enrichment')).not.toBeInTheDocument();

    rerender(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        linkedEntityCollapseState={{ [collapseKey]: true }}
        onLinkedEntityCollapseChange={vi.fn()}
      />
    );
    expect(screen.getByText('Investigation narrative')).toBeVisible();
    expect(screen.queryByRole('button', { name: /linked timeline|Alert Card/ })).not.toBeInTheDocument();
  });

  it('persists linked source visibility from compact items', () => {
    const onLinkedEntityCollapseChange = vi.fn();
    const item = {
      id: 'linked-task-item',
      type: 'task',
      task_id: 42,
      task_human_id: 'TSK-0000042',
      created_by: 'System',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      title: 'Contain endpoint',
      description: 'Task description',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      priority: 'MEDIUM',
      status: 'OPEN',
      assignee: 'bob',
      source_timeline_items: { source: { id: 'source', type: 'note', description: 'Source task note' } },
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer
        variant="compact"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        linkedEntityCollapseState={{}}
        onLinkedEntityCollapseChange={onLinkedEntityCollapseChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hide linked timeline' }));

    expect(onLinkedEntityCollapseChange).toHaveBeenCalledWith('task:42', true);
  });

  it.each(['compact', 'full'] as const)('opens the linked task editor from the %s header', (variant) => {
    const onEditLinkedTask = vi.fn();
    const item = {
      id: 'linked-task-edit-item',
      type: 'task',
      task_id: 42,
      task_human_id: 'TSK-0000042',
      created_by: 'System',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      title: 'Contain endpoint',
      description: 'Open task from timeline card',
      tags: ['containment'],
      flagged: false,
      highlighted: false,
      replies: null,
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      assignee: 'bob',
      due_date: '2026-03-15T12:00:00Z',
      case_id: 38,
      picerl_stage: 'Containment',
      source_runbook: 7,
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer
        variant={variant}
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        onEditLinkedTask={onEditLinkedTask}
      />
    );

    const header = within(screen.getByRole('group', { name: 'Item actions' }));
    for (const name of ['Reply', 'Flag', 'Highlight', 'Delete']) {
      expect(header.getByRole('button', { name })).toBeDisabled();
    }
    expect(screen.getByRole('link', { name: 'Open Task' }).closest('[data-timeline-description]')?.querySelector('button')).toBeNull();
    fireEvent.click(header.getByRole('button', { name: 'Edit' }));

    expect(onEditLinkedTask).toHaveBeenCalledWith(expect.objectContaining({
      id: 42,
      human_id: 'TSK-0000042',
      title: 'Contain endpoint',
      description: 'Open task from timeline card',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      assignee: 'bob',
      due_date: '2026-03-15T12:00:00Z',
      case_id: 38,
      tags: ['containment'],
      picerl_stage: 'Containment',
      source_runbook: 7,
    }));
  });

  it('shows a task PICERL stage on expanded case timeline task cards', () => {
    const item = {
      id: 'linked-task-picerl-item',
      type: 'task',
      task_id: 84,
      task_human_id: 'TSK-0000084',
      created_by: 'System',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      title: 'Collect endpoint evidence',
      description: 'Template-created task',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      priority: 'HIGH',
      status: 'TODO',
      assignee: null,
      due_date: null,
      case_id: 38,
      picerl_stage: 'Identification',
      source_runbook: 12,
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
      />
    );

    expect(screen.getByText('PICERL Stage')).toBeInTheDocument();
    expect(screen.getAllByText('1. Identification').length).toBeGreaterThan(0);
  });

  it('attributes nested replies without duplicating them', () => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'note-parent',
      type: 'note',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      description: 'Parent note',
      replies: {
        'note-reply-1': {
          id: 'note-reply-1',
          type: 'note',
          created_by: null,
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'First reply',
          replies: {
            'note-reply-2': {
              id: 'note-reply-2',
              type: 'note',
              created_by: 'reply-author',
              activity_kind: 'recommendation_applied',
              created_at: '2026-03-14T12:50:11.293811Z',
              timestamp: '2026-03-14T12:50:11.284000Z',
              tags: ['enrichment'],
              flagged: false,
              highlighted: false,
              description: 'Nested reply',
              replies: null,
            },
          },
        },
      },
    };

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getByText('First reply')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
    expect(screen.getAllByText('Nested reply')).toHaveLength(1);
    expect(screen.getByText('reply-author')).toBeInTheDocument();
    expect(screen.getByText('Recommendation applied')).toBeInTheDocument();
  });

  it('renders human-authored notes as ordinary note cards', () => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'human-note',
      type: 'note',
      created_by: 'analyst',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      description: 'Human triage note',
      replies: null,
    };

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Note')).toBeInTheDocument();
    expect(screen.getByText('analyst')).toBeInTheDocument();
    expect(screen.getByText('Human triage note', { selector: 'p' })).toBeInTheDocument();
  });

  it.each([
    { entityType: 'alert', kind: 'status_changed', title: 'Status changed', icon: 'arrow-right-left' },
    { entityType: 'alert', kind: 'closed_as_duplicate', title: 'Closed as duplicate', icon: 'copy-x' },
    { entityType: 'alert', kind: 'assignee_changed', title: 'Assignee changed', icon: 'user-round' },
    { entityType: 'alert', kind: 'linked_to_case', title: 'Linked to case', icon: 'link-2' },
    { entityType: 'alert', kind: 'alert_resolved', title: 'Alert resolved', icon: 'circle-check' },
    { entityType: 'case', kind: 'runbook_applied', title: 'Runbook applied', icon: 'list-checks' },
    { entityType: 'task', kind: 'status_changed', title: 'Status changed', icon: 'arrow-right-left' },
    { entityType: 'task', kind: 'closed_with_case', title: 'Closed with case', icon: 'lock-keyhole' },
  ] as const)('renders the $kind activity on the $entityType timeline', ({ entityType, kind, title, icon }) => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'activity-note',
      type: 'note',
      created_by: 'analyst',
      activity_kind: kind,
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      description: 'Details of the activity',
    };

    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType={entityType} />
    );

    expect(screen.getByText('analyst')).toBeInTheDocument();
    expect(screen.getByText(title).closest('div.border')).toHaveClass('border-neutral-border');
    expect(screen.getByText('Details of the activity', { selector: 'p' })).toBeInTheDocument();
    expect(container.querySelectorAll(`svg.lucide-${icon}`)).toHaveLength(1);
  });

  it.each([
    { kind: 'automation_started', title: 'Automation started' },
    { kind: 'automation_completed', title: 'Automation completed' },
    { kind: 'automation_failed', title: 'Automation failed' },
  ] as const)('uses a bot icon and credits the agent for $kind', ({ kind, title }) => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'automation-task-note',
      type: 'note',
      created_by: 'custom-langflow-agent',
      activity_kind: kind,
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      description: 'Details of the run',
    };

    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="task" />
    );

    expect(screen.getByText('custom-langflow-agent')).toBeInTheDocument();
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(container.querySelectorAll('svg.lucide-bot')).toHaveLength(1);
  });

  it.each([
    { entityType: 'alert', creator: 'tidemark_ai', displayedAuthor: 'tidemark_ai', tags: ['status-change', 'enrichment'] },
    { entityType: 'case', creator: 'system', displayedAuthor: 'system', tags: ['case-runbook', 'automation'] },
    { entityType: 'task', creator: 'analyst', displayedAuthor: 'analyst', tags: ['bulk-action', 'automation-completed'] },
    { entityType: 'task', creator: null, displayedAuthor: 'System', tags: ['system'] },
  ] as const)('renders an ordinary note on $entityType with author $displayedAuthor', ({ entityType, creator, displayedAuthor, tags }) => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'unclassified-note',
      type: 'note',
      created_by: creator,
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [...tags],
      description: 'Note text',
    };

    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType={entityType} />
    );

    expect(screen.getByText(displayedAuthor)).toBeInTheDocument();
    expect(screen.getByText('Note').closest('div.border')).toHaveClass('border-neutral-border');
    expect(container.querySelector('svg.lucide-bot')).not.toBeInTheDocument();
  });

  it('renders deleted replies as read-only tombstones in original timeline order', () => {
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'note-parent-with-deleted-reply',
      type: 'note',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      description: 'Parent note',
      replies: {
        'late-reply': {
          id: 'late-reply',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:50:11.293811Z',
          timestamp: '2026-03-14T12:50:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Late reply',
          replies: null,
        },
        'deleted-reply': {
          id: 'deleted-reply',
          type: '_deleted',
          deleted_at: '2026-03-14T13:00:11.293811Z',
          deleted_by: 'admin',
          original_type: 'note',
          original_timestamp: '2026-03-14T12:45:11.284000Z',
          original_created_at: '2026-03-14T12:45:11.293811Z',
          original_created_by: 'analyst',
          parent_id: 'note-parent-with-deleted-reply',
          replies: null,
        },
      },
    };

    renderWithProviders(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        onDelete={vi.fn()}
        onReply={vi.fn()}
      />
    );

    const deletedReply = screen.getByText('deleted a note');
    const lateReply = screen.getByText('Late reply');

    expect(deletedReply).toBeInTheDocument();
    expect(lateReply).toBeInTheDocument();
    expect(deletedReply.compareDocumentPosition(lateReply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('continues the parent thread when replying from the final deleted reply', () => {
    const onReply = vi.fn();
    const item: RecursiveTimelineItem<NoteItem> = {
      id: 'note-parent-with-final-deleted-reply',
      type: 'note',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      description: 'Parent note',
      replies: {
        'live-reply': {
          id: 'live-reply',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Live reply',
          replies: null,
        },
        'deleted-final-reply': {
          id: 'deleted-final-reply',
          type: '_deleted',
          deleted_at: '2026-03-14T13:00:11.293811Z',
          deleted_by: 'admin',
          original_type: 'note',
          original_timestamp: '2026-03-14T12:50:11.284000Z',
          original_created_at: '2026-03-14T12:50:11.293811Z',
          original_created_by: 'analyst',
          parent_id: 'note-parent-with-final-deleted-reply',
          replies: null,
        },
      },
    };

    renderWithProviders(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        onDelete={vi.fn()}
        onReply={onReply}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' }).at(-1)!);

    expect(onReply).toHaveBeenCalledWith('note-parent-with-final-deleted-reply');
  });

  it('renders google workspace enrichment content for internal actors', () => {
    const item = {
      id: 'actor-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      name: 'Glenn Bolton',
      title: 'Principal Consultant',
      org: 'Tidemark',
      user_id: 'glenn@glennjamin.com',
      enrichments: {
        google_workspace: {
          phone: '',
          google_id: '101004715095336966229',
          job_title: '',
          suspended: false,
          department: '',
          given_name: 'Glenn',
          family_name: 'Bolton',
          display_name: 'Glenn Bolton',
          organization: '',
          org_unit_path: '/',
          primary_email: 'glenn@glennjamin.com',
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Google Workspace Enrichment')).toBeInTheDocument();
    expect(screen.getAllByText('Glenn Bolton').length).toBeGreaterThan(0);
    expect(screen.getAllByText('glenn@glennjamin.com').length).toBeGreaterThan(0);
    expect(screen.getByText('101004715095336966229')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders servicenow user enrichment content for internal actors without duplicate VIP or privileged badges', () => {
    const item = {
      id: 'actor-servicenow-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'alice@example.com',
      is_vip: true,
      is_privileged: true,
      enrichments: {
        servicenow: {
          source_table: 'sys_user',
          record_id: 'sn-user-1',
          record_link: 'https://example.service-now.com/sys_user.do?sys_id=sn-user-1',
          matched_identifier: 'alice@example.com',
          user_name: 'alice',
          email: 'alice@example.com',
          display_name: 'Alice Analyst',
          job_title: 'Security Analyst',
          department: 'SOC',
          company: 'Tidemark',
          phone: '+1-555-0100',
          mobile_phone: '+1-555-0101',
          active: 'true',
          is_vip: true,
          is_privileged: true,
          mapped_fields: {
            vip: { field: 'vip', value: 'true', mapped: true },
            privileged: { field: 'u_privileged_user', value: '1', mapped: true },
          },
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('ServiceNow Enrichment')).toBeInTheDocument();
    expect(screen.getByText('sys_user')).toBeInTheDocument();
    expect(screen.getByText('sn-user-1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open record' })).toHaveAttribute(
      'href',
      'https://example.service-now.com/sys_user.do?sys_id=sn-user-1',
    );
    expect(screen.getByText('Alice Analyst')).toBeInTheDocument();
    expect(screen.getAllByText('alice@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Security Analyst')).toBeInTheDocument();
    expect(screen.getByText('Tidemark')).toBeInTheDocument();
    expect(screen.getByText('SOC')).toBeInTheDocument();
    expect(screen.getByText('vip')).toBeInTheDocument();
    expect(screen.getByText('u_privileged_user')).toBeInTheDocument();
    expect(screen.getAllByText('VIP')).toHaveLength(1);
    expect(screen.getAllByText('Privileged')).toHaveLength(1);
  });

  it('renders servicenow CMDB enrichment content for system cards', () => {
    const item = {
      id: 'system-servicenow-1',
      type: 'system',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      hostname: 'mail-gateway-01',
      ip_address: '10.20.30.40',
      is_critical: true,
      enrichments: {
        servicenow: {
          status: 'matched',
          source_table: 'cmdb_ci',
          record_id: 'cmdb-system-1',
          record_link: 'https://example.service-now.com/nav_to.do?uri=/cmdb_ci.do?sys_id=cmdb-system-1',
          matched_identifier: { source: 'hostname', field: 'name', value: 'mail-gateway-01' },
          name: 'mail-gateway-01',
          fqdn: 'mail-gateway-01.example.com',
          ip_address: '10.20.30.40',
          asset_tag: 'ASSET-7788',
          ci_type: 'cmdb_ci_server',
          criticality: 'critical',
          install_status: 'Installed',
          privilege_fields: {
            u_privileged_system: 'false',
          },
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('ServiceNow Enrichment')).toBeInTheDocument();
    expect(screen.getByText('cmdb_ci')).toBeInTheDocument();
    expect(screen.getByText('matched')).toBeInTheDocument();
    expect(screen.getByText('cmdb-system-1')).toBeInTheDocument();
    expect(screen.getByText('hostname / name: mail-gateway-01')).toBeInTheDocument();
    expect(screen.getAllByText('mail-gateway-01.example.com').length).toBeGreaterThan(0);
    expect(screen.getAllByText('10.20.30.40').length).toBeGreaterThan(0);
    expect(screen.getByText('ASSET-7788')).toBeInTheDocument();
    expect(screen.getByText('cmdb_ci_server')).toBeInTheDocument();
    expect(screen.getByText('critical')).toBeInTheDocument();
    expect(screen.getByText('Installed')).toBeInTheDocument();
    expect(screen.getByText('u_privileged_system')).toBeInTheDocument();
  });

  it('renders servicenow lookup errors without source record details', () => {
    const item = {
      id: 'actor-servicenow-error-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'missing@example.com',
      enrichments: {
        servicenow: {
          error: 'User not found: missing@example.com',
          matched_identifier: 'missing@example.com',
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('ServiceNow Enrichment')).toBeInTheDocument();
    expect(screen.getByText('User not found: missing@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('missing@example.com').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Open record' })).not.toBeInTheDocument();
  });

  it('does not render servicenow enrichment for absent or empty payloads', () => {
    const absentItem = {
      id: 'actor-servicenow-absent-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'absent@example.com',
    } as TimelineItem;
    const emptyItem = {
      ...absentItem,
      id: 'actor-servicenow-empty-1',
      enrichments: { servicenow: {} },
    } as TimelineItem;

    const { rerender } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={absentItem} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.queryByText('ServiceNow Enrichment')).not.toBeInTheDocument();

    rerender(
      <TimelineItemRenderer variant="full" item={emptyItem} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.queryByText('ServiceNow Enrichment')).not.toBeInTheDocument();
  });

  it('prioritizes internal actor identity and organization metadata before phone details', () => {
    const item = {
      id: 'actor-priority-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'CORP\\alice',
      contact_phone: '+1-555-0100',
      enrichments: {
        entra_id: {
          display_name: 'Alice Analyst',
          upn: 'alice@example.com',
          sam_account_name: 'alice',
          job_title: 'Security Analyst',
          department: 'SOC',
          office: 'HQ',
          manager_name: 'Morgan Manager',
          account_enabled: true,
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Alice Analyst')).toBeInTheDocument();
    expect(screen.getByText('CORP\\alice')).toBeInTheDocument();
    expect(screen.getByText('Security Analyst')).toBeInTheDocument();
    expect(screen.getByText('SOC')).toBeInTheDocument();
    expect(screen.getByText('Manager')).toBeInTheDocument();
    expect(screen.getByText('Morgan Manager')).toBeInTheDocument();
    expect(screen.getByText('Office / Location')).toBeInTheDocument();
    expect(screen.getByText('HQ')).toBeInTheDocument();

    const manager = screen.getByText('Morgan Manager');
    const phone = screen.getByText('+1-555-0100');

    expect(manager.compareDocumentPosition(phone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Disabled')).not.toBeInTheDocument();
  });

  it('shows disabled as an internal actor characteristic only when explicitly disabled', () => {
    const item = {
      id: 'actor-disabled-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'disabled@example.com',
      enrichments: {
        entra_id: {
          display_name: 'Disabled User',
          account_enabled: false,
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Disabled User')).toBeInTheDocument();
    expect(screen.getAllByText('Disabled').length).toBeGreaterThan(0);
  });

  it('renders the analyst note before enrichments for card items', () => {
    const item = {
      id: 'actor-2',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      name: 'Glenn Bolton',
      title: 'Principal Consultant',
      org: 'Tidemark',
      user_id: 'glenn@glennjamin.com',
      description: 'Bottom description',
      enrichments: {
        google_workspace: {
          phone: '',
          google_id: '101004715095336966229',
          job_title: '',
          suspended: false,
          department: '',
          given_name: 'Glenn',
          family_name: 'Bolton',
          display_name: 'Glenn Bolton',
          organization: '',
          org_unit_path: '/',
          primary_email: 'glenn@glennjamin.com',
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    const enrichmentHeading = screen.getByText('Google Workspace Enrichment');
    const description = screen.getByText('Bottom description', { selector: 'p' });

    expect(description.compareDocumentPosition(enrichmentHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders item tags in the shared footer when no description is present', () => {
    const item = {
      id: 'actor-tags-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: ['urgent', 'phishing'],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'alice@example.com',
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByLabelText('Tags')).toBeInTheDocument();
    expect(screen.getByText('urgent')).toBeInTheDocument();
    expect(screen.getByText('phishing')).toBeInTheDocument();
  });

  it('renders TTP descriptions and tags once', () => {
    const item = {
      id: 'ttp-duplicate-footer-1',
      type: 'ttp',
      created_by: 'tidemark_ai',
      created_at: '2026-06-07T19:40:32+10:00',
      timestamp: '2026-06-07T19:40:32+10:00',
      tags: ['authentication', 'ransomware'],
      flagged: false,
      highlighted: false,
      replies: null,
      title: 'TTP',
      tactic: 'Alert timeline item: ttp',
      description: 'Alert timeline item: ttp',
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getAllByText('Alert timeline item: ttp')).toHaveLength(2);
    expect(screen.getByText('Alert timeline item: ttp', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getAllByText('authentication')).toHaveLength(1);
    expect(screen.getAllByText('ransomware')).toHaveLength(1);
  });

  it('renders linked entity tags in the footer without duplicating metadata tags', () => {
    const item = {
      id: 'linked-alert-tags-1',
      type: 'alert',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: ['investigate'],
      flagged: false,
      highlighted: false,
      replies: null,
      alert_id: 42,
      title: 'Suspicious login',
      status: 'NEW',
      priority: 'MEDIUM',
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getByLabelText('Tags')).toBeInTheDocument();
    expect(screen.getAllByText('investigate')).toHaveLength(1);
  });

  it.each([
    {
      type: 'alert',
      entityType: 'case',
      markerTag: 'linked-alert',
      entityTag: 'phishing',
      fields: {
        alert_id: 42,
        title: 'Suspicious login',
        status: 'NEW',
        priority: 'MEDIUM',
      },
    },
    {
      type: 'case',
      entityType: 'alert',
      markerTag: 'linked',
      entityTag: 'executive',
      fields: {
        case_id: 7,
        title: 'Executive phishing cluster',
        status: 'NEW',
        priority: 'HIGH',
      },
    },
    {
      type: 'task',
      entityType: 'case',
      markerTag: 'linked-task',
      entityTag: 'mim',
      fields: {
        task_id: 5,
        task_human_id: 'TSK-0000005',
        title: 'Contain endpoint',
        status: 'TODO',
        priority: 'LOW',
      },
    },
  ] as const)('merges linked $type entity tags into the shared footer tag bar', ({ type, entityType, markerTag, entityTag, fields }) => {
    const item = {
      id: `linked-${type}-merged-tags`,
      type,
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      description: 'Timeline link note',
      tags: [markerTag, entityTag.toUpperCase()],
      entity_tags: [entityTag, 'priority-review'],
      flagged: false,
      highlighted: false,
      replies: null,
      ...fields,
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType={entityType} />
    );

    const tagRow = screen.getByLabelText('Tags');
    expect(within(tagRow).getByText(markerTag)).toBeInTheDocument();
    expect(within(tagRow).getByText(entityTag.toUpperCase())).toBeInTheDocument();
    expect(within(tagRow).getByText('priority-review')).toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(`^${entityTag}$`, 'i'))).toHaveLength(1);
  });

  it.each([
    {
      type: 'alert',
      entityType: 'case',
      item: {
        alert_id: 42,
        title: 'Suspicious login',
        status: 'NEW',
        priority: 'MEDIUM',
      },
    },
    {
      type: 'case',
      entityType: 'alert',
      item: {
        case_id: 7,
        title: 'Executive phishing cluster',
        status: 'NEW',
        priority: 'HIGH',
      },
    },
    {
      type: 'task',
      entityType: 'case',
      item: {
        task_id: 5,
        task_human_id: 'TSK-0000005',
        title: 'Contain endpoint',
        status: 'OPEN',
        priority: 'LOW',
      },
    },
  ] as const)('uses the shared metadata and description for linked $type cards', ({ type, entityType, item: entityFields }) => {
    const item = {
      id: `linked-${type}-description-1`,
      type,
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      description: 'Timeline link note',
      entity_description: 'Underlying **markdown** description',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      assignee: 'alice',
      ...entityFields,
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType={entityType} />
    );

    const description = screen.getByRole('region', { name: 'Description' });
    expect(within(description).getByText('markdown')).toBeInTheDocument();
    const assignee = screen.getByText('Assignee', { exact: true });
    const status = screen.getByText('Status', { exact: true });
    expect(assignee.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Timeline link note', { selector: 'p' })).toBeInTheDocument();
  });

  it('does not duplicate linked task descriptions when the timeline and entity descriptions match', () => {
    const item = {
      id: 'linked-task-description-duplicate',
      type: 'task',
      created_by: 'admin',
      created_at: '2026-06-08T15:34:23+10:00',
      updated_at: '2026-06-08T15:34:23+10:00',
      timestamp: '2026-06-08T15:34:23+10:00',
      description: 'Task created for case investigation',
      entity_description: 'Task created for case investigation',
      tags: ['linked-task'],
      flagged: false,
      highlighted: false,
      replies: null,
      task_id: 13,
      task_human_id: 'TSK-0000013',
      title: 'Implement containment measures',
      status: 'DONE',
      priority: 'CRITICAL',
      assignee: 'admin',
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getAllByText('Task created for case investigation', { selector: 'p' })).toHaveLength(1);
    expect(screen.getByText('linked-task')).toBeInTheDocument();
  });

  it('does not duplicate linked task descriptions when only a timeline description is present', () => {
    const item = {
      id: 'linked-task-description-fallback-duplicate',
      type: 'task',
      created_by: 'admin',
      created_at: '2026-06-21T14:12:48+10:00',
      updated_at: '2026-06-21T14:12:48+10:00',
      timestamp: '2026-06-21T14:12:48+10:00',
      description: 'PW Runbook Task 1782015159977',
      tags: ['linked-task'],
      flagged: false,
      highlighted: false,
      replies: null,
      task_id: 20,
      task_human_id: 'TSK-0000020',
      title: 'PW Runbook Task 1782015159977',
      status: 'TODO',
      priority: 'CRITICAL',
      assignee: null,
      created_by_task: 'admin',
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getAllByText('PW Runbook Task 1782015159977', { selector: 'p' })).toHaveLength(1);
    expect(screen.getByText('linked-task')).toBeInTheDocument();
  });

  it('renders linked source timelines when the linked entity card is expanded', () => {
    const item = {
      id: 'linked-alert-source-1',
      type: 'alert',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      alert_id: 42,
      title: 'Suspicious login',
      status: 'NEW',
      priority: 'MEDIUM',
      source_timeline_items: {
        'source-note-1': {
          id: 'source-note-1',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Source note',
          replies: null,
        },
      },
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getByText('Source note')).toBeInTheDocument();
    expect(screen.queryByText('Show alert timeline (1)')).not.toBeInTheDocument();
    expect(screen.queryByText('Hide alert timeline (1)')).not.toBeInTheDocument();
  });

  it('omits the current ACT entity from expanded linked source timelines', () => {
    const item = {
      id: 'linked-alert-source-recursion',
      type: 'alert',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      alert_id: 42,
      title: 'Suspicious login',
      status: 'NEW',
      priority: 'MEDIUM',
      source_timeline_items: {
        'source-parent-case': {
          id: 'source-parent-case',
          type: 'case',
          created_by: 'System',
          created_at: '2026-03-14T12:42:11.293811Z',
          timestamp: '2026-03-14T12:42:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          case_id: 38,
          title: 'Parent case should be hidden',
          status: 'OPEN',
          priority: 'HIGH',
          replies: null,
        },
        'source-note-visible': {
          id: 'source-note-visible',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Source note remains visible',
          replies: {
            'nested-parent-case': {
              id: 'nested-parent-case',
              type: 'case',
              created_by: 'System',
              created_at: '2026-03-14T12:46:11.293811Z',
              timestamp: '2026-03-14T12:46:11.284000Z',
              tags: [],
              flagged: false,
              highlighted: false,
              case_id: 38,
              title: 'Nested parent case should be hidden',
              status: 'OPEN',
              priority: 'HIGH',
              replies: null,
            },
          },
        },
      },
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="case" />
    );

    expect(screen.getByText('Source note remains visible')).toBeInTheDocument();
    expect(screen.queryByText('Parent case should be hidden')).not.toBeInTheDocument();
    expect(screen.queryByText('Nested parent case should be hidden')).not.toBeInTheDocument();
  });

  it('hides linked source timelines when the compact item hides its source', () => {
    const item = {
      id: 'linked-alert-source-collapsed-1',
      type: 'alert',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      alert_id: 42,
      title: 'Suspicious login',
      status: 'NEW',
      priority: 'MEDIUM',
      source_timeline_items: {
        'source-note-1': {
          id: 'source-note-1',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Source note',
          replies: null,
        },
      },
    } as unknown as TimelineItem;
    const collapseKey = getLinkedEntityCollapseKey(item)!;

    renderWithProviders(
      <TimelineItemRenderer
        variant="compact"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        linkedEntityCollapseState={{ [collapseKey]: true }}
        onLinkedEntityCollapseChange={vi.fn()}
      />
    );

    expect(screen.queryByText('Source note')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show linked timeline' })).toBeVisible();
    expect(screen.queryByText('Hide alert timeline (1)')).not.toBeInTheDocument();
  });

  it('hides linked source timelines and the removed hover toggle in compact previews', () => {
    const item = {
      id: 'linked-alert-source-compact-1',
      type: 'alert',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      updated_at: '2026-03-14T12:50:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      alert_id: 42,
      title: 'Suspicious login',
      status: 'NEW',
      priority: 'MEDIUM',
      source_timeline_items: {
        'source-note-1': {
          id: 'source-note-1',
          type: 'note',
          created_by: 'analyst',
          created_at: '2026-03-14T12:45:11.293811Z',
          timestamp: '2026-03-14T12:45:11.284000Z',
          tags: [],
          flagged: false,
          highlighted: false,
          description: 'Source note',
          replies: null,
        },
      },
    } as unknown as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        compactPreview
      />
    );

    expect(screen.queryByText('Show alert timeline (1)')).not.toBeInTheDocument();
    expect(screen.queryByText('Source note')).not.toBeInTheDocument();
  });

  it('renders attachments in the compact variant with filename and graceful incomplete state', () => {
    const item = {
      id: 'attachment-uploading-1',
      type: 'attachment',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      file_name: 'incident-notes.txt',
      mime_type: 'text/plain',
      file_size: 128,
      upload_status: 'UPLOADING',
    } as TimelineItem & AttachmentItem;

    renderWithProviders(
      <TimelineItemRenderer
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        variant="compact"
      />
    );

    expect(screen.getByText('incident-notes.txt')).toBeInTheDocument();
    expect(screen.getByText('128.00 B')).toBeInTheDocument();
    expect(screen.queryByText(/Preview unavailable/i)).not.toBeInTheDocument();
  });

  it('renders a tiny attachment preview fallback when compact text attachments exceed preview limits', () => {
    const item = {
      id: 'attachment-large-text-1',
      type: 'attachment',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      file_name: 'large-export.json',
      mime_type: 'application/json',
      file_size: 2 * 1024 * 1024,
      upload_status: 'COMPLETE',
    } as TimelineItem & AttachmentItem;

    renderWithProviders(
      <TimelineItemRenderer
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="case"
        variant="compact"
      />
    );

    expect(screen.getByText('large-export.json')).toBeInTheDocument();
    expect(screen.getByText('Preview unavailable for this text attachment.')).toBeInTheDocument();
  });

  it('groups network enrichment and expandable records under the correct endpoint', () => {
    const item: TimelineItem = {
      type: 'network_traffic', source_ip: '192.0.2.17', source_port: 0, destination_ip: '198.51.100.42', destination_port: 443,
      enrichments: {
        maxmind: { results: {
          '198.51.100.42': { databases: {
            'GeoLite2-City': { country: { iso_code: 'nz', name: 'New Zealand' }, city: { name: 'Auckland' } },
            'GeoIP2-Anonymous-IP': { is_anonymous_vpn: true },
          } },
        } },
        cross_case_observable: { correlations: [
          { observable_value: '198.51.100.42', match_count: 1, max_lookback_days: 30, matches: [
            { entity_type: 'case', human_id: 'CAS-0000002', title: 'Related case' },
          ] },
          { observable_value: '192.0.2.17', match_count: 0, matches: [] },
        ] },
      },
    };
    renderWithProviders(<TimelineItemRenderer item={item} variant="full" index={0} total={1} entityId={38} entityType="case" />);
    const table = screen.getByRole('table', { name: 'Network endpoints' });
    const source = within(table).getByText('Source').closest('tr')!;
    const destination = within(table).getByText('Destination').closest('tr')!;
    expect(source).toHaveTextContent('192.0.2.17:0');
    expect(source).toHaveTextContent('0 matches');
    expect(source).not.toHaveTextContent('VPN');
    expect(destination).toHaveTextContent('198.51.100.42:443');
    expect(destination).toHaveTextContent('Auckland');
    expect(destination.querySelector('[data-country-code="NZ"]')).toBeInTheDocument();
    expect(destination).toHaveTextContent('VPN');
    expect(within(destination).getByRole('link', { name: /Live search/ })).toHaveAttribute('href', '/search?q=198.51.100.42');
    expect(screen.getByRole('link', { name: /Related case/ })).toHaveAttribute('href', '/cases/CAS-0000002');
    fireEvent.click(within(destination).getByRole('button', { name: 'Collapse destination matches' }));
    expect(screen.queryByText('Related case')).toBeNull();
    fireEvent.click(within(destination).getByText('Destination'));
    expect(screen.getByText('Related case')).toBeVisible();
    expect(screen.queryByText('MaxMind Enrichment')).toBeNull();
  });

  it('renders multiple provider blocks through the shared enrichment wrapper', () => {
    const item = {
      id: 'observable-1',
      type: 'observable',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      observable_type: 'IP',
      observable_value: '1.1.1.1',
      enrichments: {
        maxmind: {
          results: {
            '1.1.1.1': {
              ip: '1.1.1.1',
              databases: {
                'GeoLite2-ASN': {
                  network: '1.1.1.0/24',
                  autonomous_system_number: 13335,
                  autonomous_system_organization: 'Cloudflare, Inc.',
                },
              },
            },
          },
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('MaxMind Enrichment')).toBeInTheDocument();
    expect(screen.getByText('Cloudflare, Inc.')).toBeInTheDocument();
  });

  it('renders cross-timeline observable correlation matches', () => {
    const item = {
      id: 'observable-correlation-1',
      type: 'observable',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      observable_type: 'IP',
      observable_value: '203.0.113.10',
      enrichments: {
        cross_case_observable: {
          observable_type: 'IP',
          observable_value: '203.0.113.10',
          max_lookback_days: 180,
          match_count: 3,
          matches: [
            {
              entity_type: 'alert',
              entity_id: 12,
              human_id: 'ALT-0000012',
              title: 'Matching alert',
              status: 'NEW',
              priority: 'HIGH',
              updated_at: '2026-03-15T12:00:00Z',
            },
            {
              entity_type: 'case',
              entity_id: 34,
              human_id: 'CAS-0000034',
              title: 'Matching case',
              status: 'OPEN',
              priority: 'MEDIUM',
              updated_at: '2026-03-14T12:00:00Z',
            },
            {
              entity_type: 'task',
              entity_id: 56,
              human_id: 'TSK-0000056',
              title: 'Matching task',
              status: 'TODO',
              priority: 'LOW',
              updated_at: '2026-03-13T12:00:00Z',
            },
          ],
        },
      },
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Observable Correlation')).toBeInTheDocument();
    expect(screen.getByText('3 matches')).toBeInTheDocument();
    expect(screen.getByText('180d lookback')).toBeInTheDocument();
    expect(screen.getByText('ALT-0000012')).toBeInTheDocument();
    expect(screen.getByText('CAS-0000034')).toBeInTheDocument();
    expect(screen.getByText('TSK-0000056')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ALT-0000012/i })).toHaveAttribute('href', '/alerts/ALT-0000012');
    expect(screen.getByText('Matching alert')).toBeInTheDocument();
    expect(screen.getByText('Matching case')).toBeInTheDocument();
    expect(screen.getByText('Matching task')).toBeInTheDocument();
    expect(screen.queryByText('alert')).not.toBeInTheDocument();
  });

  it('lets observable cards fill the timeline width at their natural height', () => {
    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" index={0} total={1} entityId={38} entityType="alert"
        item={{ id: 'observable-1', type: 'observable', observable_type: 'IP', observable_value: '1.1.1.1' }} />
    );
    const card = container.querySelector('.group\\/3e384f9c')!;
    expect(card.className).toContain('w-full');
    expect(card.className).not.toContain('max-w-');
    expect(card.className).not.toContain('h-full');
  });

  it('replaces the card primary icon with a spinner while enrichment is active', () => {
    const item = {
      id: 'observable-1',
      type: 'observable',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      observable_type: 'IP',
      observable_value: '1.1.1.1',
      enrichment_status: 'pending',
    } as TimelineItem;

    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    const card = container.querySelector('.group\\/3e384f9c');
    const timelineItem = container.querySelector('#timeline-item-observable-1');

    expect(card).not.toBeNull();
    expect(timelineItem?.querySelector('svg.animate-spin')).not.toBeNull();
  });

  it('renders a refresh enrichment button as the trailing footer action for enrichable items', () => {
    const item = {
      id: 'actor-refresh-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'alice@example.com',
    } as TimelineItem;

    useResolvedLinkTemplatesMock.mockReturnValue({
      data: [
        {
          id: 1,
          template_id: 'email-link',
          name: 'Email',
          icon: <span>Mail</span>,
          icon_name: 'mail',
          tooltip: 'Email alice@example.com',
          url: 'mailto:alice@example.com',
          display_order: 1,
        },
      ],
    });

    const { container } = renderWithProviders(
      <TimelineItemRenderer
        variant="full"
        item={item}
        index={0}
        total={1}
        entityId={38}
        entityType="alert"
      />
    );

    const emailButton = screen.getByRole('button', { name: 'Email alice@example.com' });
    const refreshButton = screen.getByRole('button', { name: /refresh enrichment/i });
    const trailingFooterGroup = container.querySelector('.ml-auto');

    expect(emailButton).toBeInTheDocument();
    expect(useResolvedLinkTemplatesMock).toHaveBeenCalledWith(
      item,
      true,
      {
        surface: 'timeline_item',
        entity_type: 'alert',
      },
    );
    expect(refreshButton).toBeInTheDocument();
    expect(trailingFooterGroup).not.toBeNull();
    expect(trailingFooterGroup).toContainElement(refreshButton);
    expect(trailingFooterGroup).not.toContainElement(emailButton);
  });

  it('keeps the refresh enrichment button right-aligned without link template buttons', () => {
    const item = {
      id: 'actor-refresh-only-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'alice@example.com',
    } as TimelineItem;

    const { container } = renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    const refreshButton = screen.getByRole('button', { name: /refresh enrichment/i });
    const rightAlignedFooterGroup = refreshButton.closest('.ml-auto');

    expect(refreshButton).toBeInTheDocument();
    expect(rightAlignedFooterGroup).not.toBeNull();
    expect(rightAlignedFooterGroup).toContainElement(refreshButton);
  });

  it('shows the failed enrichment badge and still uses the refresh button for retryable failures', () => {
    const item = {
      id: 'actor-failed-1',
      type: 'internal_actor',
      created_by: 'admin',
      created_at: '2026-03-14T12:40:11.293811Z',
      timestamp: '2026-03-14T12:40:11.284000Z',
      tags: [],
      flagged: false,
      highlighted: false,
      replies: null,
      user_id: 'alice@example.com',
      enrichment_status: 'failed',
    } as TimelineItem;

    renderWithProviders(
      <TimelineItemRenderer variant="full" item={item} index={0} total={1} entityId={38} entityType="alert" />
    );

    expect(screen.getByText('Enrichment Failed')).toBeInTheDocument();
    const refreshButton = screen.getByRole('button', { name: /retry enrichment/i });

    expect(refreshButton).toBeInTheDocument();

    fireEvent.click(refreshButton);

    expect(mutateMock).toHaveBeenCalledWith({ itemId: 'actor-failed-1' });
  });
});

describe('Compact timeline cards', () => {
  const props = { variant: 'compact', index: 0, total: 1, entityId: 38, entityType: 'case' } as const;

  beforeEach(() => {
    window.localStorage.clear();
    useResolvedLinkTemplatesMock.mockReturnValue({ data: [] });
  });

  it('opens from the compact surface while respecting controls, selected text and keyboard focus', () => {
    const onFlag = vi.fn();
    const item: TimelineItem = { id: 'summary', type: 'note', created_by: 'Nina', description: 'Review this evidence' };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} onFlag={onFlag} />);
    const expand = () => screen.getByRole('button', { name: 'Expand item details' });
    fireEvent.click(screen.getByRole('button', { name: 'Flag' }));
    expect(onFlag).toHaveBeenCalledWith('summary');
    const text = screen.getByText('Review this evidence');
    const selection = window.getSelection()!;
    selection.selectAllChildren(text);
    fireEvent.click(text);
    expect(expand()).toHaveAttribute('aria-expanded', 'false');
    selection.removeAllRanges();
    fireEvent.click(text);
    const collapse = screen.getByRole('button', { name: 'Collapse item details' });
    expect(collapse).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapse, { detail: 0 });
    expect(expand()).toHaveFocus();
  });

  it('keeps each network lookup with its matching endpoint', () => {
    const item: TimelineItem = {
      id: 'network', type: 'network_traffic', source_ip: '192.0.2.2', destination_ip: '198.51.100.1',
      enrichments: { cross_case_observable: { match_count: 8, correlations: [
        { observable_value: '198.51.100.1', match_count: 8 },
        { observable_value: '192.0.2.2', match_count: 0 },
      ] } },
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('Source').parentElement).toHaveTextContent('0 hits');
    expect(screen.getByText('Destination').parentElement).toHaveTextContent('8 hits');
  });

  it('separates network endpoints and distinguishes a missing port from port zero', () => {
    const item: TimelineItem = {
      id: 'traffic', type: 'network_traffic', protocol: 'TCP',
      source_ip: '2001:db8:12:1::42', source_port: 0,
      destination_ip: '203.0.113.18', destination_port: null,
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('Source')).toBeVisible();
    expect(screen.getByText('Destination')).toBeVisible();
    expect(screen.getByText('2001:db8:12:1::42')).toBeVisible();
    expect(screen.getByText('203.0.113.18')).toBeVisible();
    expect(screen.getByText('TCP')).toBeVisible();
    const ports = screen.getAllByText('Port');
    expect(ports[0]).toHaveTextContent('Port 0');
    expect(ports[1]).toHaveTextContent('Port —');
  });

  it('keeps inline Markdown and per-item attribution through expansion and collapse', () => {
    const item: TimelineItem = {
      id: 'handoff', type: 'note', created_by: 'Nina', audit: { edited: true },
      description: '**Handoff** · Review `FIN-LT-042`',
      created_at: '2026-03-12T10:23:00Z', timestamp: '2026-03-11T11:45:00Z',
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} sortBy="created_at" />);
    expect(screen.getByText('Handoff').tagName).toBe('STRONG');
    expect(screen.getByText('FIN-LT-042').tagName).toBe('CODE');
    expect(screen.getByTitle(/2026-03-12T/)).toBeVisible();
    expect(screen.getByText('(edited)')).toBeVisible();
    for (const label of ['Expand item details', 'Collapse item details']) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(screen.getByText('Nina')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Copy item ID handoff' })).toBeVisible();
    }
  });

  it('keeps both ends and the complete text of a long digest', () => {
    const hash = '0123456789abcdef'.repeat(4);
    renderWithProviders(<TimelineItemRenderer {...props} item={{ type: 'forensic_artifact', hash, hash_type: 'sha256' }} />);
    expect(screen.getByText('SHA256')).toBeVisible();
    expect(screen.getByText('01234567').parentElement?.textContent).toBe(hash);
    expect(screen.getByText('89abcdef')).toBeVisible();
  });

  it('does not infer a confidence value when attribution is unscored', () => {
    const item = { id: 'threat', type: 'threat_actor', name: 'Example' };
    const { rerender } = renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.queryByRole('meter')).toBeNull();
    rerender(<TimelineItemRenderer {...props} item={{ ...item, confidence: 0 }} />);
    expect(screen.getByRole('meter', { name: 'Confidence' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('uses only the matching IP enrichment and keeps zero hits', () => {
    const item: TimelineItem = {
      type: 'observable', observable_type: 'IP', observable_value: '203.0.113.18',
      enrichments: {
        maxmind: { results: {
          '203.0.113.18': { databases: {
            'GeoLite2-Country': { country: { iso_code: 'NL' } },
            'GeoLite2-ASN': { autonomous_system_number: 64500 },
          } },
          '203.0.113.19': { databases: { 'GeoLite2-Country': { country: { iso_code: 'JP' } } } },
        } },
        cross_case_observable: { match_count: 0 },
      },
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('NL')).toBeVisible();
    expect(screen.getByText('64500')).toBeVisible();
    expect(screen.getByText('0 hits')).toBeVisible();
    expect(screen.queryByText('JP')).toBeNull();
  });

  it('summarizes sessions without disclosing transcript entries until expanded', () => {
    const item: TimelineItem = {
      type: 'ai_agent_session', id: 'session', session: {
        id: 'review', agent: 'Review', started: '09:24', ended: '09:36',
        entries: [
          { id: 'prompt', type: 'user', text: 'Read the report' },
          { id: 'command', type: 'tool', tool: 'open', kind: 'read', outcome: 'Failed' },
        ],
      },
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('12 min')).toBeVisible();
    expect(screen.getByText(/1 failed/)).toBeVisible();
    expect(screen.queryByText('Read the report')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand item details' }));
    expect(screen.getByText('Read the report')).toBeVisible();
  });

  it('never includes deleted content or the original author in the summary', () => {
    const item: TimelineItem = {
      id: 'deleted', type: '_deleted', original_type: 'attachment',
      deleted_by: 'Jules', deleted_at: '2026-03-12T10:23:00Z',
      description: 'Hidden content', original_created_by: 'Hidden author',
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('Attachment removed')).toBeVisible();
    expect(screen.getByText('Removed by Jules')).toBeVisible();
    expect(screen.queryByText(/Hidden/)).toBeNull();
  });

  it('keeps process arguments selectable and expands to the exact command without copying it', async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    const command = '"report.exe"  --format csv  ' + 'a'.repeat(600);
    const item: TimelineItem = {
      type: 'process', id: 'report', process_name: 'report.exe', command_line: command,
      user_account: 'analyst', process_id: 12, parent_process_id: 0, exit_code: 0, duration: 0,
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('PID 12')).toBeVisible();
    expect(screen.getByText('analyst')).toBeVisible();
    expect(screen.getByText('Parent PID')).toHaveTextContent('Parent PID 0');
    expect(screen.getByText('Exit code')).toHaveTextContent('Exit code 0');
    expect(screen.getByText('Duration')).toHaveTextContent('Duration 0 s');
    const args = screen.getByText('--format');
    expect(args.parentElement?.textContent).not.toContain('report.exe');
    expect(args.closest('button')).toBeNull();
    const selection = window.getSelection()!;
    selection.selectAllChildren(args);
    fireEvent.click(args);
    expect(screen.getByRole('button', { name: 'Expand item details' })).toBeVisible();
    selection.removeAllRanges();
    await user.click(args);
    const execution = within(screen.getByLabelText('Process execution'));
    expect(execution.getByText('Account')).toBeVisible();
    expect(execution.getByText('analyst')).toBeVisible();
    expect(execution.getAllByText('0')).toHaveLength(2);
    expect(execution.getByText('0 s')).toBeVisible();
    const text = screen.getByText(/^"report.exe"/);
    expect(text.textContent).toBe(command);
    expect(screen.queryByRole('button', { name: /copy command/i })).toBeNull();
    await user.click(text);
    expect(copy).not.toHaveBeenCalled();
  });

  it('omits unknown execution fields and an absent command from a partial process', () => {
    const item: TimelineItem = { type: 'process', id: 'partial', process_name: 'worker', process_id: 0 };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    expect(screen.getByText('PID 0')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Expand item details' }));
    expect(screen.getByText('0')).toBeVisible();
    expect(screen.queryByText('Command line')).toBeNull();
    expect(screen.queryByText('Exit code')).toBeNull();
    expect(screen.queryByText('Parent PID')).toBeNull();
  });

  it('opens the complete process tree from the three-line preview', async () => {
    const item: TimelineItem = {
      type: 'process_tree', id: 'processes', hostname: 'test-machine',
      processes: [1, 2, 3, 4].map(pid => ({
        id: String(pid), process_name: 'process-' + pid, process_id: pid,
        parent_id: pid === 1 ? null : String(pid - 1), is_alert_source: pid === 2,
      })),
    };
    renderWithProviders(<TimelineItemRenderer {...props} item={item} />);
    const preview = within(screen.getByRole('group', { name: 'Process tree' }));
    expect(preview.getAllByRole('button')).toHaveLength(3);
    expect(preview.queryByText('process-4')).toBeNull();
    fireEvent.click(preview.getByRole('button', { name: /process-2/ }));
    const viewer = await screen.findByRole('dialog', { name: /Process tree/ });
    expect(within(viewer).getByText('process-4')).toBeVisible();
  });
});
