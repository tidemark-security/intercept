import { resolvedLinkTemplateQueryKey } from '@/hooks/useUserLinkTemplates';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type RefObject } from 'react';

// Resolve one visible entry at a time. A fast scroll should not fan out into
// template requests for the whole timeline. Entries keep their links once seen.
export function useVisibleTimelineLinks(root: RefObject<HTMLElement | null>, items: unknown) {
  const client = useQueryClient();
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return;
    const pending = new Set<HTMLElement>();
    let timer: number | undefined;
    function next() {
      timer = undefined;
      const entry = pending.values().next().value;
      if (!entry) return;
      if (!client.isFetching({ queryKey: resolvedLinkTemplateQueryKey })) {
        pending.delete(entry);
        observer.unobserve(entry);
        const key = entry.dataset.linkScope!;
        setSeen(previous => previous.has(key) ? previous : new Set(previous).add(key));
      }
      if (pending.size) timer = window.setTimeout(next, 100);
    }
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!(target instanceof HTMLElement)) continue;
        if (isIntersecting) pending.add(target);
        else pending.delete(target);
      }
      if (timer === undefined && pending.size) timer = window.setTimeout(next, 100);
    }, { rootMargin: '200px' });
    root.current.querySelectorAll<HTMLElement>('[data-link-scope]').forEach(node => observer.observe(node));
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [client, items, root]);
  return seen;
}
