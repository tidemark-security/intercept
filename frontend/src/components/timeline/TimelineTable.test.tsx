import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '../../../tests/test-utils';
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
