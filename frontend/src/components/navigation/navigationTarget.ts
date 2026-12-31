import './navigationTarget.css';

let dismissPointer: (() => void) | undefined;

export function pointToItem(viewport: HTMLElement, target: HTMLElement) {
  dismissPointer?.();
  // Escape the scroll pane's clipping and any transformed preview ancestors.
  const arrow = document.createElement('div');
  arrow.setAttribute('aria-hidden', 'true');
  document.body.append(arrow);
  let frame: number;
  const timer = window.setTimeout(dismiss, 2200);
  dismissPointer = dismiss;

  function dismiss() {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    target.removeAttribute('data-navigation-target');
    arrow.remove();
    dismissPointer = undefined;
  }

  // Follow scrolling and layout changes for the short lifetime of the cue.
  function position() {
    const card = target.getBoundingClientRect();
    const pane = viewport.getBoundingClientRect();
    if (!card.width || card.bottom <= pane.top || card.top >= pane.bottom) {
      dismiss();
      return;
    }
    // Apply after measuring so a repeat jump to the same card restarts its fade.
    if (!target.hasAttribute('data-navigation-target')) {
      target.setAttribute('data-navigation-target', '');
    }
    const above = card.top - pane.top > pane.bottom - card.bottom;
    const edge = above ? card.top : card.bottom;
    arrow.hidden = edge < pane.top - 1 || edge > pane.bottom + 1;
    arrow.dataset.navigationArrow = above ? 'above' : 'below';
    arrow.style.left = `${card.left + card.width / 2}px`;
    arrow.style.top = `${edge}px`;
    frame = requestAnimationFrame(position);
  }
  position();
}
