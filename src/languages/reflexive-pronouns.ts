import type { Person, ReflexivePronoun } from './shape';

/** The third person's pronoun, reflexive whatever the subject ("se", "sich"). */
export const third = (): ReflexivePronoun => ({ persons: ['3s', '3p'] });
/** A pronoun that is reflexive only with this subject in its clause ("jeg er lei meg"). */
export const person = (persons: Person, subject: string, more: Partial<ReflexivePronoun> = {}): ReflexivePronoun => ({ persons: [persons], subject, ...more });
