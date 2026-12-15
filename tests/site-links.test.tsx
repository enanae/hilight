import { render, screen } from '@testing-library/preact';
import { describe, expect, it } from 'vitest';
import { SiteLinks } from '../src/app/components/SiteLinks';

describe('the links from the app to the website pages', () => {
  it('opens Features and Compare in a new tab, under the app address', () => {
    render(<SiteLinks />);
    const features = screen.getByRole('link', { name: 'Features' });
    const compare = screen.getByRole('link', { name: 'Compare with LingQ' });
    expect(features.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}features/`);
    expect(compare.getAttribute('href')).toBe(`${import.meta.env.BASE_URL}compare/`);
    for (const link of [features, compare]) expect(link.getAttribute('target')).toBe('_blank');
  });
});
