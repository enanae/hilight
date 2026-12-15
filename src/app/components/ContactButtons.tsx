import type { JSX } from 'preact';
import { Icon } from './Icon';
import { REPORT_PROBLEM_URL, SAY_HELLO_URL } from '../feedback';

/**
 * The two ways to write to the maker, as buttons side by side: "Say hello"
 * (a GitHub discussion, for anything) and "Report a problem" (a GitHub
 * issue). Both open GitHub in a new tab.
 */
export function ContactButtons(): JSX.Element {
  return (
    <span class="contact-buttons">
      <a class="btn btn-secondary" href={SAY_HELLO_URL} target="_blank" rel="noopener noreferrer">
        Send feedback
        <Icon name="out" class="btn-arrow" />
      </a>
      <a class="btn btn-secondary" href={REPORT_PROBLEM_URL} target="_blank" rel="noopener noreferrer">
        Report a problem
        <Icon name="out" class="btn-arrow" />
      </a>
    </span>
  );
}
