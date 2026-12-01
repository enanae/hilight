import { act, cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { pageSaid, resetSaid, saidAlready, say } from '../src/app/announce';
import { LiveRegion } from '../src/app/components/LiveRegion';
import { translationSaid, type State } from '../src/app/components/PhraseTranslation';
import { StatusChoice } from '../src/app/components/StatusChoice';

afterEach(cleanup);

describe("the page's live region (audit findings 2 and 7)", () => {
  it('joins two messages said together, and says the same message twice by changing its text', () => {
    resetSaid();
    say('casa: Learning', 1000);
    say('Forms of “casa” had different levels', 1050);
    expect(pageSaid.value).toBe('casa: Learning Forms of “casa” had different levels');
    say('casa: Known', 5000);
    expect(pageSaid.value).toBe('casa: Known');
    say('casa: Known', 9000);
    expect(pageSaid.value).toBe('casa: Known ');
    say('casa: Known', 13_000);
    expect(pageSaid.value).toBe('casa: Known');
    // An undo offer the popup's region said is not said again when it moves to a toast.
    saidAlready('Name removed');
    say('Name removed', 20_000);
    expect(pageSaid.value).toBe('casa: Known');
    say('Name removed', 25_000);
    expect(pageSaid.value).toBe('Name removed');
  });

  it('is drawn empty and takes its text only after it has been in the page a moment, then swaps text in place', async () => {
    const { rerender } = render(<LiveRegion id="r" text="Definition loaded." />);
    const region = document.getElementById('r')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toBe('');
    await waitFor(() => expect(region.textContent).toBe('Definition loaded.'));
    rerender(<LiveRegion id="r" text="No definition found." />);
    await waitFor(() => expect(region.textContent).toBe('No definition found.'));
    expect(document.getElementById('r')).toBe(region);
  });
});

describe('the translation said in the phrase sheet (audit finding 8)', () => {
  it('says a download at most every quarter, then its end', () => {
    const quarter = { current: -1 };
    const working = (progress: number): State => ({ kind: 'working', progress });
    const said = [0, 0.1, 0.24, 0.25, 0.3, 0.49, 0.5, 0.74, 0.76, 0.99].map((p) => translationSaid(working(p), quarter, 'es', 'en'));
    expect(said.filter(Boolean)).toEqual(['Getting Spanish to English ready: 25%', 'Getting Spanish to English ready: 50%', 'Getting Spanish to English ready: 75%']);
    expect(translationSaid({ kind: 'done', text: 'the cat sleeps' }, quarter, 'es', 'en')).toBe('the cat sleeps');
    expect(translationSaid({ kind: 'working', progress: null }, quarter, 'es', 'en')).toBeNull();
  });
});

describe('a level control with no level chosen (leftover 15)', () => {
  it('shows no option as chosen when the current level is null, and is described by its caption', () => {
    render(
      <>
        <div id="caption">Save as</div>
        <StatusChoice class="x" label="Phrase status" describedBy="caption" current={null} onChoose={() => {}} />
      </>,
    );
    const group = screen.getByRole('group', { name: 'Phrase status', description: 'Save as' });
    expect([...group.querySelectorAll('button')].filter((b) => b.classList.contains('current') || b.hasAttribute('aria-current'))).toHaveLength(0);
    act(() => {});
  });
});
