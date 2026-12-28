/**
 * What is said about words in no backup (Ane, 15 Dec): Safari's seven days as a warning where they apply, and
 * elsewhere what a backup is for, with no warning (26 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import { aboutBackups, cardSentence, deletesAfterSevenDays, isSafari, onceBackedUp, whereWordsAre, whyBackUp, whyBeforeALongBreak, type RiskClues } from '../src/app/backup-risk';

const words = (n: number) => ({ words: n, phrases: 0, notes: 0 });

const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const WINDOWS_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

const clues = (over: Partial<RiskClues>): RiskClues => ({ userAgent: MAC_SAFARI, place: 'elsewhere', device: 'Mac', standalone: false, kept: false, ...over });

describe('the risk to words in no backup', () => {
  it('tells Safari apart from the browsers that also name Safari', () => {
    expect(isSafari(MAC_SAFARI)).toBe(true);
    expect(isSafari(IPHONE_SAFARI)).toBe(true);
    expect(isSafari(MAC_CHROME)).toBe(false);
    expect(isSafari(IPHONE_CHROME)).toBe(false);
    expect(isSafari(WINDOWS_FIREFOX)).toBe(false);
  });

  it('names Safari and its seven days on a Mac, even when Safari promised to keep the data', () => {
    expect(whereWordsAre(clues({}))).toBe('Your words are saved only in Safari on this computer.');
    expect(deletesAfterSevenDays(clues({ kept: true }))).toBe(true);
    expect(whyBeforeALongBreak(clues({}))).toBe('In Safari, data from a website is deleted after seven days without a visit. With a backup, you can get your words back.');
    expect(onceBackedUp(clues({}))).toBe('Keep a copy of the backup file somewhere else too, such as in an email to yourself, in case this computer is lost or breaks. If your words are gone after a long break, there will be a Restore from backup button on Home.');
  });

  it('names the seven days in any browser tab on an iPhone, which all share Safari’s rule', () => {
    const chrome = clues({ userAgent: IPHONE_CHROME, place: 'ios-browser', device: 'iPhone' });
    expect(deletesAfterSevenDays(clues({ userAgent: IPHONE_SAFARI, place: 'ios-browser', device: 'iPhone' }))).toBe(true);
    expect(deletesAfterSevenDays(chrome)).toBe(true);
    expect(whyBeforeALongBreak(chrome)).toBe('In this browser, data from a website is deleted after seven days without a visit. With a backup, you can get your words back.');
  });

  it('names the device alone for HiLight on the Home Screen or in the Dock, where no browser is in sight', () => {
    const home = clues({ userAgent: IPHONE_SAFARI, place: 'ios-home-screen', device: 'iPhone', standalone: true });
    expect(whereWordsAre(home)).toBe('Your words are saved only on this iPhone.');
    expect(deletesAfterSevenDays(home)).toBe(false);
    expect(whyBackUp(home)).toBe('With a backup, you can get them back if this iPhone is lost or breaks.');
    expect(deletesAfterSevenDays(clues({ standalone: true }))).toBe(false);
  });

  it('says what a backup is for in every other browser, and never that the browser may delete the words', () => {
    const firefox = clues({ userAgent: WINDOWS_FIREFOX, device: 'Windows computer' });
    expect(deletesAfterSevenDays(firefox)).toBe(false);
    expect(whyBackUp(firefox)).toBe('With a backup, you can get them back if this computer is lost or breaks, or if the data in this browser is deleted.');
  });

  it('says it in one short sentence on the start page', () => {
    const phone = clues({ userAgent: IPHONE_SAFARI, place: 'ios-browser', device: 'iPhone' });
    const firefox = clues({ userAgent: WINDOWS_FIREFOX, device: 'Windows computer' });
    const nineDaysAgo = Date.now() - 9 * 86_400_000;
    expect(cardSentence(phone, undefined, words(12))).toBe('Make a backup before you go more than a week without opening HiLight, so that you don’t lose your words.');
    expect(cardSentence(phone, nineDaysAgo, words(46))).toBe('46 words have changed since your last backup. Make a new one before you go more than a week without opening HiLight.');
    expect(cardSentence(phone, nineDaysAgo, words(0))).toBe('Your last backup was 9 days ago. All your words, phrases and notes are in it.');
    expect(cardSentence(firefox, undefined, words(12))).toBe('With a backup, you can get your words back if this computer is lost or breaks.');
    expect(cardSentence(firefox, nineDaysAgo, words(1))).toBe('Your last backup was 9 days ago. Since then, 1 word has changed.');
    expect(cardSentence(firefox, nineDaysAgo, { words: 3, phrases: 2, notes: 1 })).toBe('Your last backup was 9 days ago. Since then, 3 words, 2 phrases and 1 note have changed.');
  });

  it('explains the rest on the Backups page', () => {
    const firefox = clues({ userAgent: WINDOWS_FIREFOX, device: 'Windows computer' });
    expect(aboutBackups(clues({}), false)).toBe(whyBeforeALongBreak(clues({})));
    expect(aboutBackups(firefox, false)).toBe(whyBackUp(firefox));
    expect(aboutBackups(firefox, true)).toBe(onceBackedUp(firefox));
  });
});
