import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAutoScroll } from './useAutoScroll';

afterEach(() => {
  vi.useRealTimers();
  document.getElementById('timeline-item-reply')?.remove();
});

function mountReply() {
  const reply = document.createElement('div');
  reply.id = 'timeline-item-reply';
  reply.scrollIntoView = vi.fn();
  document.body.append(reply);
  return reply;
}

it('scrolls to a rendered reply immediately and leaves later interactions alone', () => {
  vi.useFakeTimers();
  const reply = mountReply();
  const { rerender } = renderHook(() => useAutoScroll({
    elementId: 'reply', idPrefix: 'timeline-item-', onScrollComplete: vi.fn(),
  }));
  expect(reply.scrollIntoView).toHaveBeenCalledTimes(1);
  rerender();
  vi.runAllTimers();
  expect(reply.scrollIntoView).toHaveBeenCalledTimes(1);
});

it('cancels pending retries when the requested item changes', () => {
  vi.useFakeTimers();
  const { rerender } = renderHook((elementId: string | null) => useAutoScroll({ elementId }), {
    initialProps: 'timeline-item-reply' as string | null,
  });
  rerender(null);
  const reply = mountReply();
  vi.runAllTimers();
  expect(reply.scrollIntoView).not.toHaveBeenCalled();
});
