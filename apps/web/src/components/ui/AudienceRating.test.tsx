import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AudienceRating, RatingBadge, RatingRing, ratingTier } from './Media.js';

describe('AudienceRating', () => {
  it('renders the average and a compact vote count with an accessible label', () => {
    render(<AudienceRating rating={{ average: 8.4, count: 12345 }} />);
    const badge = screen.getByRole('img', {
      name: 'People’s rating 8.4 out of 10 from 12345 votes',
    });
    expect(badge).toHaveTextContent('8.4');
    // The count is locale-formatted (12K, 12,3 mil, …); only assert it is present.
    expect(badge.textContent?.replace('8.4', '').trim().length).toBeGreaterThan(1);
  });

  it('renders nothing when nobody has voted', () => {
    const { container } = render(<AudienceRating rating={{ average: null, count: 0 }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ratingTier', () => {
  it.each([
    [9.2, 'excellent'],
    [8.5, 'excellent'],
    [8.4, 'good'],
    [7, 'good'],
    [6.9, 'average'],
    [5.5, 'average'],
    [5.4, 'poor'],
    [4, 'poor'],
    [3.9, 'bad'],
    [0, 'bad'],
  ])('puts %s in the %s band', (average, tier) => {
    expect(ratingTier(average)).toBe(tier);
  });
});

describe('RatingRing', () => {
  it('fills the ring to the score and tags it with its band', () => {
    const { container } = render(<RatingRing value={7.8} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('data-tier', 'good');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.rating-ring-fill')).toHaveAttribute(
      'stroke-dasharray',
      '78 100',
    );
  });

  it('clamps out-of-range scores', () => {
    const { container } = render(<RatingRing value={12} />);
    expect(container.querySelector('.rating-ring-fill')).toHaveAttribute(
      'stroke-dasharray',
      '100 100',
    );
  });
});

describe('RatingBadge', () => {
  it("shows the owner's rating with a You label and a ring in its band", () => {
    const { container } = render(<RatingBadge rating={9} />);
    const badge = screen.getByRole('img', { name: 'Your rating 9 out of 10' });
    expect(badge).toHaveTextContent('You9');
    expect(container.querySelector('svg')).toHaveAttribute('data-tier', 'excellent');
  });

  it('can omit the label where the context already names the owner', () => {
    render(<RatingBadge rating={6} showLabel={false} />);
    expect(screen.getByRole('img', { name: 'Your rating 6 out of 10' })).toHaveTextContent(/^6$/);
  });

  it('renders nothing when unrated', () => {
    const { container } = render(<RatingBadge rating={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
