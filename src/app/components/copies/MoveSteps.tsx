/**
 * Moving to another device, for new-phone day (story KW13): three steps, in Backups and on Settings' own page for it.
 * On a phone or tablet the backup goes on to the share sheet; on a computer it is a file to send.
 */
import type { JSX } from 'preact';
import { sendsCopies, sendsWith } from '../../../device-kind';
import { pressWord } from '../../input-modality';

/** The button that makes the backup to send. */
export const moveButtonName = (): string => (sendsCopies() ? 'Back up and send' : 'Back up now');

export function MoveSteps(): JSX.Element {
  return (
    <ol class="copies-move-steps">
      <li>
        {sendsCopies()
          ? `${pressWord()} “${moveButtonName()}”, and send the file to your other device, for example with ${sendsWith()}.`
          : `${pressWord()} “${moveButtonName()}”. The file is saved in your Downloads folder. Send it to your other device, for example with ${sendsWith()}.`}
      </li>
      <li>On the other device, open HiLight and choose “Restore from backup”.</li>
      <li>Keep the old device until you see your words on the new one.</li>
    </ol>
  );
}
