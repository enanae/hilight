/** Which screen, panel or dialog is open, and the ways to open and close them. */
import { effect, signal } from '@preact/signals';
import type { Book, Level } from '../types';
import { requestSettingsPlace, type SettingsPlace } from './settings-book';
import { textSheetOpen } from './light-surfaces';
import { type CameFrom, lastLooked, vocabularySeek } from './definition-card';
import { language } from './language-settings';

/** The side panels exclude each other. */
export const panel = signal<'toc' | 'vocab' | null>(null);

/** Whether the reading screen is shown (a book open, opening, or one that did not open), not the start page: its top is the desk tone (theme.ts). */
export const readingScreen = signal(false);

/**
 * The book shown in the reader, and whether it is shown in vertical text: the reader keeps them in these signals
 * (book-reader.ts), so that the start page, messages and frames can read them without the reader's code (main.tsx).
 */
export const shownBook = signal<Book | null>(null);
/** The book is closed and its card slides off Home, which comes into view under it (book-card.ts). */
export const bookLeaving = signal(false);
export const verticalShown = signal(false);
/** Whether the book shown reads right to left (the reader keeps it here, so that light parts need not import it). */
export const rtlShown = signal(false);
/** Whether the words of the section shown are being marked: the loading page waits for them (cover.ts). */
export const wordsBeingMarked = signal(false);
/**
 * A right-to-left book open: on <html> as data-book-dir="rtl", so that on a computer the places' columns, but for Contents, open on the
 * left, beside Close, which the bottom bar puts at the left in such a book (column-side.css; product owner, 17 Dec 2026:
 * the usual right-to-left convention). The start page and left-to-right books keep them on the right.
 */
effect(() => {
  if (typeof document === 'undefined') return;
  const rtl = rtlShown.value && shownBook.value !== null;
  if (rtl) document.documentElement.dataset.bookDir = 'rtl';
  else delete document.documentElement.dataset.bookDir;
});
/** 'analyser' is the question whether to download a word analyser, for the language in analyserQuestion. */
export const modal = signal<'settings' | 'help' | 'analyser' | 'practice' | 'diary' | 'sort' | 'copies' | 'paste' | 'books' | null>(null);
export const referenceOpen = signal(false);
/**
 * A practice session is running, or a card is asking for the word itself: on a laptop the book beside Practice shows as
 * plain paper meanwhile, so that the word's highlight on the page doesn't give the answer away (F1).
 */
export const practiceAnswerHidden = signal(false);
/**
 * One step back inside the open dialog place (a Settings page to its contents, a sitting to the Diary), while there is
 * one: Escape and the phone's back take it before closing the place (round E, story CF8).
 */
export const dialogStepBack = signal<(() => void) | null>(null);

export function togglePanel(which: 'toc' | 'vocab'): void {
  panel.value = panel.value === which ? null : which;
}

/** Open the practice dialog (the toolbar's More menu, the vocabulary panel, the L key and the start screen). */
/** The session the practice dialog opens with chosen, when one was asked for: My phrases, from Vocab listing them (FS4). */
export const practiceSource = signal<'phrases' | null>(null);

export function openPractice(source: 'phrases' | null = null): void {
  practiceSource.value = source;
  modal.value = 'practice';
}

/** The round offered on Home (practice-round.ts), in Vocabulary or at a chapter's end (practice-offer.ts), started as Practice opens: exactly these words. */
export const practiceRoundWords = signal<readonly string[] | null>(null);

/** Whether closing Practice opens Vocabulary again, where its round was started. */
const backToVocabulary = signal(false);

/**
 * Vocabulary is open again because Practice, which had come over it, was closed. It is there at once, and only Practice
 * moves: it slid up as Practice slid down, with the page under both between them (the iPhone's films of 30 Dec 2026).
 */
export const vocabularyLayUnder = signal(false);
effect(() => {
  if (panel.value !== 'vocab') vocabularyLayUnder.value = false;
});

/**
 * Where the round was started: on Home, which offers Practice itself, so that a step back leads to Practice's start; or
 * beside the words it asks for, in Vocabulary or at a chapter's end, where the reader goes back to those.
 */
export const practiceRoundFrom = signal<'home' | 'words'>('home');

export function openPracticeRound(words: readonly string[], from: 'home' | 'words'): void {
  practiceRoundFrom.value = from;
  // Asked before Practice opens: Vocabulary closes as it does (one place at a time, below).
  const fromVocabulary = panel.peek() === 'vocab';
  practiceSource.value = null;
  practiceRoundWords.value = words;
  modal.value = 'practice';
  backToVocabulary.value = fromVocabulary;
}

/** Close Practice: back to Vocabulary's list when its round was started there, else to the page under it. */
export function closePractice(): void {
  if (modal.value !== 'practice') return;
  const back = backToVocabulary.value;
  modal.value = null;
  if (!back) return;
  panel.value = 'vocab';
  vocabularyLayUnder.value = true;
}

// Practice closed some other way (another place opened over it): the next opening is an ordinary one.
effect(() => {
  if (modal.value !== 'practice') backToVocabulary.value = false;
});

/* One place at a time: a place opened while Contents or Vocabulary is open takes its place, rather than lying over it
   (Ane, 15 Dec: on a laptop, Practice opened from the start page lay over an open Vocabulary). Settings and Help are
   looked at and left, back to what was open (the word list's "Find names in this book" opens Settings; Escape out of
   Help gives Contents back), so they leave it open; so does the analyser's question, a small dialog. */
const LEAVES_THE_PANEL = new Set(['analyser', 'settings', 'help']);
effect(() => {
  const opened = modal.value;
  if (opened !== null && !LEAVES_THE_PANEL.has(opened) && panel.peek() !== null) panel.value = null;
});

/** What Settings goes back to, one step back, when it was opened from inside something else: Escape and the phone's
 * back return to that place and task. Its Close closes, to the book or the page under it (R23 sam-6, margit-12: Close
 * from Settings opened in the Text sheet gave the sheet back, and a second Close was needed to read on). */
export type SettingsReturn = 'help' | 'text-sheet' | 'copies';
const settingsReturn = signal<SettingsReturn | null>(null);

/** Open Settings at `place`; a step back out of it goes back to `returnTo` when given. */
export function openSettingsAt(place: SettingsPlace, returnTo: SettingsReturn | null = null): void {
  settingsReturn.value = returnTo;
  requestSettingsPlace(place);
  modal.value = 'settings';
}

/** What HiLight sends out and keeps, in one place: Settings at the Data page (story DD8). */
export function openDataPage(returnTo: SettingsReturn | null = null): void {
  openSettingsAt({ page: 'privacy' }, returnTo);
}

// Settings closed some other way (another dialog opened over it): the next opening is an ordinary one.
effect(() => {
  if (modal.value !== 'settings') settingsReturn.value = null;
});

/** Close Settings all the way: its Close, a swipe down. What it was opened from stays closed. */
export function closeSettings(): void {
  if (modal.value !== 'settings') return;
  settingsReturn.value = null;
  modal.value = null;
}

/** One step back out of Settings (Escape, the phone's back): to where it was opened from, else closed. */
export function backOutOfSettings(): void {
  // Escape closes it twice over (the shortcut, then the dialog's own cancel): the second finds it gone.
  if (modal.value !== 'settings') return;
  const back = settingsReturn.value;
  settingsReturn.value = null;
  modal.value = back === 'help' || back === 'copies' ? back : null;
  if (back === 'text-sheet') textSheetOpen.value = true;
}

/** Escape in an open dialog place: one step back inside it, else out of it, to where it was opened from. */
export function escapeDialog(): void {
  const back = dialogStepBack.value;
  if (back) back();
  else if (modal.value === 'settings') backOutOfSettings();
  else closeDialog();
}

/** Close the open dialog the way its own Close button does. */
export function closeDialog(): void {
  if (modal.value === 'settings') closeSettings();
  else if (modal.value === 'practice') closePractice();
  else modal.value = null;
}

/** The vocabulary panel's level filter: 'all' or a level's id. Kept here so that the bottom bar's counts can open the panel filtered. */
export const vocabFilter = signal<'all' | Level>('all');

/** Open the vocabulary panel showing one level's words, or all of them. */
export function openVocabulary(filter: 'all' | Level = 'all'): void {
  // One place at a time (see the effect after openPractice): Vocabulary takes the place of an open one.
  if (modal.value !== null && modal.value !== 'analyser') closeDialog();
  vocabFilter.value = filter;
  panel.value = 'vocab';
}

/**
 * Open the vocabulary panel on one word's page (R18 Q5: a tap on a highlighted word outside the book opens it). `word`
 * as the list keeps it, its dictionary form. Closes the dialog the word was tapped in (the diary, practice's end).
 * The panel opens before the seek is set; the seek, marked `page`, opens the word's page as well as finding its row.
 */
export function openVocabularyAt(word: string, fromCard = false, cameFrom?: CameFrom): void {
  if (modal.value !== null) closeDialog();
  lastLooked.value = { language: language.value, word };
  vocabFilter.value = 'all';
  panel.value = 'vocab';
  vocabularySeek.value = { language: language.value, word, page: true, ...(fromCard && { fromCard: true }), ...(cameFrom && { cameFrom }) };
}
