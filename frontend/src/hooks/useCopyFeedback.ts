import { useEffect, useState, type MouseEvent } from 'react';

export function useCopyFeedback(value: string) {
  const [feedback, setFeedback] = useState<'' | 'Copied' | 'Copy failed'>('');
  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(''), 2000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  async function handleCopy(event: MouseEvent) {
    event.stopPropagation();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Copied');
    } catch {
      setFeedback('Copy failed');
    }
  }

  return { handleCopy, feedback, copied: feedback === 'Copied' };
}
