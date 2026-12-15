import { screen, waitFor } from '@testing-library/preact';

/**
 * The dialog of that name once its code has arrived: Settings, Help and
 * Practice first show their frame (lazy.tsx), which has the same name.
 */
export function findDialog(name: string): Promise<HTMLElement> {
  return waitFor(() => {
    const dialog = screen.getByRole('dialog', { name });
    if (dialog.classList.contains('modal-frame')) throw new Error(`The ${name} dialog still shows its frame`);
    return dialog;
  });
}
