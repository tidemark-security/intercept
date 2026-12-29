import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../tests/test-utils';
import { QueueSearchHighlightScope } from '@/components/search/QueueSearchHighlight';
import type { TimelineItem } from '@/types/timeline';
import './eventHandlers';
import { TimelineTable } from './TimelineTable';

const context = { entityId: 25, entityType: 'case', linkedEntityCollapseState: {} } as const;
const timestamp = '2026-11-29T06:00:00Z';

function note(
  id: string,
  description: string,
  thread: Pick<TimelineItem, 'parent_id' | 'replies'> = {},
): TimelineItem {
  return { id, type: 'note', description, created_by: 'Analyst', timestamp, ...thread };
}

describe('TimelineTable', () => {
  it('highlights matches in the readable text of Markdown notes', () => {
    renderWithProviders(
      <QueueSearchHighlightScope query="handoff">
        <TimelineTable items={[note('match', '**Handoff** to the team')]} context={context} sortBy="timestamp" actions={{}} />
      </QueueSearchHighlightScope>,
    );
    expect(screen.getByText('Handoff')).toHaveAttribute('data-search-highlight');
  });

  it('keeps replies immediately after their parent at one visible nesting level', () => {
    const grandchild = note('grandchild', 'Nested reply', { parent_id: 'child' });
    const child = note('child', 'First reply', {
      parent_id: 'parent',
      replies: { grandchild },
    });
    const sibling = note('sibling', 'Second reply', { parent_id: 'parent' });
    const parent = note('parent', 'Thread parent', { replies: { child, sibling } });
    const next = note('next', 'Next top-level item');

    renderWithProviders(
      <TimelineTable items={[parent, next]} context={context} sortBy="timestamp" actions={{}} />,
    );

    const table = screen.getByRole('table', { name: 'Timeline items' });
    const [, parentRow, childRow, nestedRow, siblingRow, nextRow] = within(table).getAllByRole('row');
    expect(parentRow).toHaveTextContent('Thread parent');
    expect(childRow).toHaveAccessibleName('Reply, level 1');
    expect(childRow).toHaveTextContent('First reply');
    expect(nestedRow).toHaveAccessibleName('Reply, level 1');
    expect(nestedRow).toHaveTextContent('Nested reply');
    expect(siblingRow).toHaveAccessibleName('Reply, level 1');
    expect(siblingRow).toHaveTextContent('Second reply');
    expect(nextRow).toHaveTextContent('Next top-level item');
  });

  it('toggles one detail panel at a time from row clicks and the chevron', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <TimelineTable
        items={[note('first', '## First note details'), note('second', '## Second note details')]}
        context={context}
        sortBy="timestamp"
        actions={{}}
      />,
    );

    const first = screen.getByText('First note details').closest('tr')!;
    const second = screen.getByText('Second note details').closest('tr')!;

    await user.click(within(first.cells[1]).getByRole('button'));
    expect(within(first).getByRole('button', { name: 'Expand Note details', expanded: false })).toBeVisible();
    await user.click(within(first).getByText('First note details'));
    const collapseFirst = within(first).getByRole('button', { name: 'Collapse Note details', expanded: true });
    const firstPanel = document.getElementById(collapseFirst.getAttribute('aria-controls')!);
    expect(firstPanel).toBe(first.nextElementSibling);
    expect(within(firstPanel!).getByRole('heading', { name: 'First note details' })).toBeVisible();

    await user.click(second.cells[0]);
    expect(within(first).getByRole('button', { name: 'Expand Note details', expanded: false })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'First note details' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Second note details' })).toBeVisible();

    const collapseSecond = within(second).getByRole('button', { name: 'Collapse Note details' });
    collapseSecond.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('heading', { name: 'Second note details' })).not.toBeInTheDocument();

    await user.click(second);
    expect(within(second).getByRole('button', { name: 'Collapse Note details', expanded: true })).toBeVisible();
    await user.click(second);
    expect(within(second).getByRole('button', { name: 'Expand Note details', expanded: false })).toBeVisible();
  });

  it('limits row actions for linked records, their source items, and deleted replies', async () => {
    const user = userEvent.setup();
    const actions = {
      onReply: vi.fn(),
      onFlag: vi.fn(),
      onHighlight: vi.fn(),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
      onLinkedEntityCollapseChange: vi.fn(),
    };
    const linked: TimelineItem = {
      id: 'linked',
      type: 'case',
      case_id: 26,
      title: 'Evidence case',
      created_by: 'Analyst',
      source_timeline_items: { source: note('source', 'Linked source evidence') },
    };
    const deleted: TimelineItem = {
      id: 'deleted',
      type: '_deleted',
      original_type: 'note',
      deleted_by: 'Analyst',
      deleted_at: timestamp,
      parent_id: 'thread',
    };
    const parent = note('thread', 'Thread with deleted reply', { replies: { deleted } });
    renderWithProviders(
      <TimelineTable
        items={[note('editable', 'Editable note'), linked, parent]}
        context={context}
        sortBy="timestamp"
        actions={actions}
      />,
    );

    const openRowMenu = async (summary: string) => {
      const row = screen.getByText(summary, { exact: false }).closest('tr')!;
      await user.click(within(row).getByRole('button', { name: /^Actions for / }));
      return within(screen.getByRole('menu'));
    };
    const labels = (menu: ReturnType<typeof within>) => menu.getAllByRole('menuitem')
      .map((item: HTMLElement) => item.textContent);

    const writable = await openRowMenu('Editable note');
    expect(labels(writable)).toEqual(['Reply', 'Flag', 'Highlight', 'Edit', 'Copy item ID', 'Delete']);
    await user.click(writable.getByRole('menuitem', { name: 'Flag' }));
    expect(actions.onFlag).toHaveBeenCalledWith('editable');
    expect(screen.queryByRole('button', { name: 'Collapse Note details' })).not.toBeInTheDocument();

    const linkedMenu = await openRowMenu('Evidence case');
    expect(labels(linkedMenu)).toEqual(['Hide linked timeline', 'Copy item ID']);
    await user.click(linkedMenu.getByRole('menuitem', { name: 'Hide linked timeline' }));
    expect(actions.onLinkedEntityCollapseChange).toHaveBeenCalledWith('case:26', true);

    const source = screen.getByRole('row', { name: 'Linked source item, level 1' });
    await user.click(within(source).getByRole('button', { name: 'Actions for Note' }));
    expect(labels(within(screen.getByRole('menu')))).toEqual(['Copy item ID']);
    await user.keyboard('{Escape}');

    const deletedMenu = await openRowMenu('Deleted note');
    expect(labels(deletedMenu)).toEqual(['Reply', 'Copy item ID']);
    await user.click(deletedMenu.getByRole('menuitem', { name: 'Reply' }));
    expect(actions.onReply).toHaveBeenCalledWith('thread');
  });
});

describe('inline timeline summaries', () => {
  function show(items: TimelineItem[]) {
    renderWithProviders(
      <TimelineTable items={items} context={context} sortBy="timestamp" actions={{}} />,
    );
    return Array.from(screen.getByRole<HTMLTableElement>('table').tBodies[0].rows);
  }

  it('keeps the same priority, title, state and ID columns with missing or optional fields', () => {
    const rows = show([
      { type: 'alert', alert_id: 4821, title: 'Sign in', priority: 'CRITICAL', status: 'NEW' },
      { type: 'case', case_id: 348, title: 'Finance', priority: 'HIGH', status: 'IN_PROGRESS' },
      { type: 'task', task_id: 928, title: 'Verify', priority: 'MEDIUM', status: 'TODO', assignee: 'Nina' },
      { type: 'case', case_id: 351 },
    ]);
    const expected = [
      ['P1', 'Sign in', 'New', 'ALT-0004821'],
      ['P2', 'Finance', 'In Progress', 'CAS-0000348'],
      ['P3', 'Verify', 'To Do', 'TSK-0000928'],
      ['', 'Untitled case', '', 'CAS-0000351'],
    ];
    rows.forEach((row, index) => {
      const grid = within(row.cells[2]).getByRole('link').parentElement!.parentElement!;
      expect(grid.children).toHaveLength(4);
      expected[index].forEach((text, i) => expect(grid.children[i]).toHaveTextContent(text));
    });
    expect(rows[2]).toHaveTextContent('Nina');
  });

  it('places both indicators by the type, preserves zero and omits an unknown confidence', () => {
    const rows = show([
      { type: 'threat_actor', name: 'Amber Finch', flagged: true, highlighted: true, confidence: 78 },
      { type: 'threat_actor', tag_id: 'cluster-42', confidence: 0 },
      { type: 'threat_actor', name: 'Unknown' },
    ]);
    for (const name of ['Flagged', 'Highlighted']) {
      expect(within(rows[0].cells[0]).getByRole('img', { name })).toBeVisible();
      expect(within(rows[0].cells[2]).queryByRole('img', { name })).toBeNull();
      expect(within(rows[1]).queryByRole('img', { name })).toBeNull();
    }
    expect(screen.getAllByRole('meter').map(node => node.getAttribute('aria-valuenow'))).toEqual(['78', '0']);
    expect(rows[1].cells[2]).toHaveTextContent('0%');
    expect(rows[2].cells[2]).not.toHaveTextContent('Confidence');
  });

  it('shows enrichment status and summaries without overriding completed tasks', () => {
    const rows = show([
      { type: 'system', hostname: 'Device', enrichments: { servicenow: { asset_tag: 'LT-0417' } } },
      { type: 'internal_actor', user_id: 'mchen', enrichments: { servicenow: { display_name: 'Mara Chen', department: 'IT' } } },
      { type: 'observable', enrichment_status: 'failed' },
      { type: 'observable', enrichment_status: 'in_progress' },
      { type: 'task', task_id: 12, status: 'DONE', due_date: '2020-01-01T00:00:00Z' },
    ]);
    expect(rows[0]).toHaveTextContent('Asset LT-0417');
    expect(rows[1]).toHaveTextContent('Mara Chen');
    expect(rows[1]).toHaveTextContent('IT');
    expect(within(rows[2]).getByLabelText('Enrichment failed')).toBeVisible();
    expect(within(rows[3]).getByLabelText('Enrichment in progress')).toBeVisible();
    expect(rows[4]).toHaveTextContent('Completed');
    expect(rows[4]).not.toHaveTextContent('Overdue');
  });

  it('uses supplied flags and only available enrichment fields', () => {
    const rows = show([
      { type: 'system', hostname: 'LAPTOP', is_critical: true, is_internet_facing: true },
      { type: 'observable', observable_type: 'IP', observable_value: '203.0.113.18', enrichments: {
        maxmind: { results: { '203.0.113.18': { databases: {
          'GeoLite2-Country': { country: { iso_code: 'NL' } },
          'GeoLite2-ASN': { autonomous_system_number: 64500 },
        } } } },
        cross_case_observable: { match_count: 0 },
      } },
      { type: 'observable', observable_type: 'IP', observable_value: '192.0.2.42' },
    ]);
    expect(rows[0]).toHaveTextContent('Critical');
    expect(rows[0]).toHaveTextContent('Internet Facing');
    expect(rows[1]).toHaveTextContent('CC NL');
    expect(rows[1]).toHaveTextContent('ASN 64500');
    expect(rows[1]).toHaveTextContent('Lookup 0 hits');
    expect(rows[2]).not.toHaveTextContent(/ASN|CC |Lookup/);
  });

  it('follows ancestry without siblings and stops on malformed cycles', () => {
    const rows = show([
      { type: 'process_tree', processes: [
        { id: 'root', process_name: 'parent', process_id: 1 },
        { id: 'other', parent_id: 'root', process_name: 'sibling', process_id: 2 },
        { id: 'focus', parent_id: 'root', process_name: 'source', process_id: 3, is_alert_source: true },
        { id: 'child', parent_id: 'focus', process_name: 'viewer', process_id: 4 },
      ] },
      { type: 'process_tree', processes: [{ id: 'self', parent_id: 'self', process_name: 'loop', process_id: 5 }] },
    ]);
    expect(rows[0].cells[2].textContent).toMatch(/parent.*source.*viewer/);
    expect(rows[0]).not.toHaveTextContent('sibling');
    expect(rows[1].cells[2]).toHaveTextContent(/^loop$/);
  });

  it('preserves inline formatting and handles partial technical records', () => {
    const rows = show([
      note('n', '**Handoff** on `device`'),
      { type: 'attachment', id: 'file', file_name: 'empty.log', file_size: 0, upload_status: 'COMPLETE' },
      { type: 'network_traffic', source_ip: '2001:db8::1', source_port: 0, destination_ip: '192.0.2.1', protocol: 'TCP' },
      { type: 'process', process_name: 'sync.exe', process_id: 0, command_line: 'sync.exe --report daily.csv' },
      { type: 'registry_change', registry_key: 'Settings', old_data: '', new_data: 'updated' },
      { type: 'ai_agent_session', session: { id: 'session', entries: [
        { id: 'msg', type: 'user', text: 'Review' },
        { id: 'action', type: 'tool', tool: 'Read', kind: 'read', outcome: 'Failed' },
      ] } },
    ]);
    expect(rows[0].querySelector('strong')).toHaveTextContent('Handoff');
    expect(rows[0].querySelector('code')).toHaveTextContent('device');
    expect(rows[1]).toHaveTextContent('0 B');
    expect(within(rows[1]).getByRole('button', { name: 'Download empty.log' })).toBeVisible();
    expect(rows[2]).toHaveTextContent('[2001:db8::1]:0');
    expect(rows[3]).toHaveTextContent('PID: 0');
    expect(rows[3]).toHaveTextContent('--report daily.csv');
    expect(rows[4].querySelector('del')).toHaveTextContent('(empty)');
    expect(rows[4].querySelector('ins')).toHaveTextContent('updated');
    expect(rows[5]).toHaveTextContent('1 prompt · 1 call');
    expect(rows[5]).toHaveTextContent('1 failed');
  });
});
