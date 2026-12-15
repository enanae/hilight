// Second of all, after delete-everything.ts: a copy of the reader's data before a new version changes any of it
// (app/update-copy.ts). Its own module so that it runs before the modules main.tsx imports after it.
import { keepCopyIfUpdated } from './app/update-copy';

void keepCopyIfUpdated();
