import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../../tests/test-utils';
import '@/components/timeline/eventHandlers';
import type { TimelineItem } from '@/types/timeline';
import { formatTimestampForPreference } from '@/utils/timezonePreference';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import { TimelineEntries } from './TimelineEntries';

const event = { created_by: 'analyst', created_at: '2026-01-01T12:00:00Z' };
const note: TimelineItem = { ...event, id: 'note', type: 'note', description: 'Investigation notes' };
const task: TimelineItem = {
  ...event, id: 'link', type: 'task', task_id: 2, task_human_id: 'TSK-0000002', title: 'Inspect endpoint',
  source_timeline_items: { note },
};
const base = {
  items: [note], entityId: 1, entityType: 'case' as const, detail: 'compact' as const,
  editable: true, linkedEntityCollapseState: {},
};

afterEach(() => localStorage.clear());

describe('Timeline enrichment actions', () => {
  const traffic = { ...event, id: 'traffic', type: 'network_traffic', source_ip: '192.0.2.1' };

  it.each(['row', 'compact', 'full'] as const)('shows the action only in the Full footer from %s', async detail => {
    const user = userEvent.setup();
    renderWithProviders(<TimelineEntries {...base} detail={detail} items={[traffic]} />);
    if (detail !== 'full') {
      expect(screen.queryByRole('button', { name: /\bEnrich$/ })).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Expand Network Traffic details' }));
    }
    expect(screen.getByRole('button', { name: /\bEnrich$/ })).toBeEnabled();
  });

  it('keeps the footer and menu in sync while preserving earlier records', async () => {
    const user = userEvent.setup();
    const item = { ...traffic, enrichments: { maxmind: { country: 'AU' } } };
    const card = (enrichment_status?: string) => (
      <TimelineEntries {...base} detail="full" items={[{ ...item, enrichment_status }]} />
    );
    const view = renderWithProviders(card());
    expect(screen.getByRole('button', { name: /\bRefresh$/ })).toBeEnabled();
    for (const state of ['pending', 'in_progress']) {
      view.rerender(card(state));
      expect(screen.getByRole('button', { name: /\bEnriching$/ })).toBeDisabled();
      expect(screen.getByText('MaxMind record')).toBeVisible();
    }
    await user.click(screen.getByRole('button', { name: 'Actions for Network Traffic' }));
    expect(screen.getByRole('menuitem', { name: 'Refresh enrichment' })).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    view.rerender(card('failed'));
    expect(screen.getByRole('button', { name: /\bRetry$/ })).toBeEnabled();
    view.rerender(card('complete'));
    expect(screen.getByRole('button', { name: /\bRefresh$/ })).toBeEnabled();
  });

  it('excludes read-only, linked and ineligible items', () => {
    const view = renderWithProviders(<TimelineEntries {...base} detail="full" editable={false} items={[traffic]} />);
    expect(screen.queryByRole('button', { name: /\bEnrich$/ })).toBeNull();
    view.rerender(<TimelineEntries {...base} detail="full"
      items={[{ ...task, source_timeline_items: { traffic } }, { ...traffic, id: 'empty', source_ip: '' }]} />);
    expect(screen.getByText('Linked · Network Traffic')).toBeVisible();
    expect(screen.queryByRole('button', { name: /\bEnrich$/ })).toBeNull();
  });
});

describe('Timeline date dividers', () => {
  const at = (day: number) => new Date(2026, 0, day, 12).toISOString();
  const items = [
    { ...note, id: 'old', timestamp: at(-14) },
    { ...note, id: 'older', timestamp: at(-12) },
    { ...note, id: 'recent', timestamp: at(1) },
    { ...note, id: 'yesterday', timestamp: at(2), replies: {
      reply: { ...note, id: 'reply', parent_id: 'yesterday', timestamp: at(3) },
    } },
    { ...note, id: 'today', timestamp: at(3) },
  ];
  const labels = () => screen.queryAllByRole('separator').map(el => el.textContent);

  afterEach(() => vi.useRealTimers());

  it.each(['row', 'compact', 'full'] as const)('groups visible threads by the active sort date in %s', detail => {
    vi.useFakeTimers({ now: new Date(at(3)) });
    const props = { ...base, detail, items };
    const view = renderWithProviders(<TimelineEntries {...props} />);
    const expected = ['December 2025', '2 days ago', 'Yesterday', 'Today'];
    expect(labels()).toEqual(expected);
    expect(screen.getAllByRole('listitem')).toHaveLength(items.length);
    expect(screen.getByRole('group', { name: 'Reply, level 1' })).toBeVisible();
    view.rerender(<TimelineEntries {...props} items={[...items].reverse()} />);
    expect(labels()).toEqual([...expected].reverse());
    view.rerender(<TimelineEntries {...props} sortBy="created_at" />);
    expect(labels()).toEqual([]);
    view.rerender(<TimelineEntries {...props} matchesItem={item => item.id === 'today' || item.id === 'reply'} />);
    expect(labels()).toEqual(['Yesterday', 'Today']);
    view.rerender(<TimelineEntries {...props} matchesItem={item => item.id === 'reply'} />);
    expect(labels()).toEqual([]);
  });

  it('updates relative labels at local midnight without reloading', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 3, 23, 59, 59) });
    renderWithProviders(<TimelineEntries {...base} items={items.slice(-2)} />);
    expect(labels()).toEqual(['Yesterday', 'Today']);
    act(() => vi.advanceTimersByTime(1000));
    expect(labels()).toEqual(['2 days ago', 'Yesterday']);
  });
});

describe('Live timeline cards', () => {
  it('copies individual metadata values without expanding the card', async () => {
    const user = userEvent.setup();
    const item = { ...note, timestamp: '2025-12-30T17:30:00Z' };
    renderWithProviders(<TimelineEntries {...base} items={[item]} />);
    const trigger = screen.getByRole('button', { name: 'Show item metadata' });
    await user.click(trigger);
    const panel = within(screen.getByRole('dialog', { name: 'Item metadata' }));
    for (const [label, value] of [
      ['event timestamp', formatTimestampForPreference(new Date(item.timestamp), 'local')],
      ['created timestamp', formatTimestampForPreference(new Date(event.created_at), 'local')],
      ['item ID', 'note'],
    ]) {
      const button = panel.getByRole('button', { name: new RegExp('^Copy ' + label) });
      expect(button).toHaveTextContent(value);
      await user.click(button);
      expect(await navigator.clipboard.readText()).toBe(value);
      expect(within(button).getByRole('status')).toHaveTextContent('Copied');
    }
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('article')).toHaveAttribute('data-size', 'compact');
  });

  it.each(['row', 'compact', 'full'] as const)('routes marks, edits and replies to the actual item in %s', async detail => {
    const user = userEvent.setup();
    const onFlag = vi.fn();
    const onHighlight = vi.fn();
    const onReply = vi.fn();
    const onEdit = vi.fn();
    const parent = { ...note, flagged: true, replies: { reply: { ...note, id: 'reply', parent_id: note.id, highlighted: true } } };
    renderWithProviders(<TimelineEntries {...base} items={[parent]} detail={detail} onFlag={onFlag}
      onHighlight={onHighlight} onEdit={onEdit} onReply={onReply} />);
    const [root, reply] = screen.getAllByRole('article');
    expect(root.parentElement).toHaveClass(appearance.flagged);
    expect(reply.parentElement).toHaveClass(appearance.highlighted);
    await user.click(within(root).getByRole('button', { name: 'Unflag' }));
    await user.click(within(reply).getByRole('button', { name: 'Remove highlight' }));
    expect(onFlag).toHaveBeenCalledWith('note');
    expect(onHighlight).toHaveBeenCalledWith('reply');
    await user.click(within(reply).getByRole('button', { name: 'Actions for Note' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledWith('reply');
    await user.click(within(root).getByRole('button', { name: 'Actions for Note' }));
    await user.click(screen.getByRole('menuitem', { name: 'Reply on thread' }));
    expect(onReply).toHaveBeenCalledWith('note');
    expect(root).toHaveAttribute('data-size', detail);
  });

  it('keeps links out of clipped email excerpts and restores them on expansion', async () => {
    const user = userEvent.setup();
    const email: TimelineItem = {
      ...event, id: 'mail', type: 'email', subject: 'Review request',
      description: 'Review the [report](https://example.test/report) for details.',
    };
    renderWithProviders(<TimelineEntries {...base} items={[email]} />);
    const excerpt = screen.getByLabelText('Item note');
    expect(excerpt).toHaveTextContent('Review the report for details.');
    expect(within(excerpt).queryByRole('link')).toBeNull();
    await user.click(excerpt);
    const body = screen.getByLabelText('Item note');
    expect(within(body).getByRole('link')).toHaveAttribute('href', 'https://example.test/report');
  });

  it('keeps linked sources read-only, with unique anchors and linked task editing', async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    const collapse = vi.fn();
    renderWithProviders(<TimelineEntries {...base} items={[task, note]} onFlag={vi.fn()} onEdit={vi.fn()}
      onDelete={vi.fn()} onReply={vi.fn()} onEditLinkedTask={edit} onLinkedEntityCollapseChange={collapse} />);
    const source = screen.getByRole('group', { name: 'Linked source item, level 1' });
    expect(document.querySelectorAll('#timeline-item-note')).toHaveLength(1);
    expect(source).not.toContainElement(document.getElementById('timeline-item-note'));
    expect(within(source).queryByRole('button', { name: 'Flag' })).toBeNull();
    await user.click(within(source).getByRole('button', { name: 'Actions for Note' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    expect(screen.getByRole('menuitem', { name: 'Copy item ID' })).toBeVisible();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Actions for Task' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: 2, title: task.title }));
    await user.click(screen.getByRole('button', { name: 'Hide linked timeline' }));
    expect(collapse).toHaveBeenCalledWith('task:2', true);
  });

  it('restores expanded Compact entries only in the owning timeline', async () => {
    const user = userEvent.setup();
    const first = renderWithProviders(<TimelineEntries {...base} />);
    await user.click(screen.getByRole('button', { name: 'Expand Note details' }));
    first.unmount();
    const another = renderWithProviders(<TimelineEntries {...base} entityId={2} />);
    expect(screen.getByRole('article')).toHaveAttribute('data-size', 'compact');
    another.unmount();
    renderWithProviders(<TimelineEntries {...base} />);
    expect(screen.getByRole('article')).toHaveAttribute('data-size', 'full');
    await user.click(screen.getByText('Note'));
    expect(screen.getByRole('article')).toHaveAttribute('data-size', 'compact');
  });

  it('deletes only the selected entry and suppresses edits in read-only mode', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const items = [note, { ...note, id: 'second' }];
    const props = { ...base, items, onDelete, onEdit: vi.fn(), onFlag: vi.fn() };
    const view = renderWithProviders(<TimelineEntries {...props} />);
    await user.click(screen.getAllByRole('button', { name: 'Actions for Note' })[1]);
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('second');
    view.rerender(<TimelineEntries {...props} editable={false} />);
    expect(screen.queryByRole('button', { name: 'Flag' })).toBeNull();
    await user.click(screen.getAllByRole('button', { name: 'Actions for Note' })[0]);
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
  });
});
