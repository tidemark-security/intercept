import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TimelineDescriptionBlock } from './TimelineDescriptionBlock';

describe('TimelineDescriptionBlock', () => {
  it('places searchable tags before the single action footer', () => {
    const { container } = render(
      <TimelineDescriptionBlock tags={['urgent', 'phishing']} actionButtons={<button>Download</button>} />
    );
    const tags = screen.getByRole('group', { name: 'Tags' });
    const footer = container.querySelector('[data-timeline-description]')!;
    expect(within(tags).getByRole('link', { name: 'urgent' })).toHaveAttribute('href', '/search?tag=urgent');
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Download' }));
    expect(tags.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelectorAll('[data-timeline-description]')).toHaveLength(1);
  });

  it('omits empty tag rows and footers', () => {
    const { container } = render(<TimelineDescriptionBlock tags={[' ']} />);
    expect(container).toBeEmptyDOMElement();
  });
});
