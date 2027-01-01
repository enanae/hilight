import { sendsCopies } from '../../device-kind';
import type { IconName } from './Icon';

/** The icon of every "Back up now": a phone sends the file to another app, a computer downloads it. */
export const backUpIcon = (): IconName => (sendsCopies() ? 'share' : 'back-up');
