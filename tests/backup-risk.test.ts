/**
 * The risk said on the Backups card (Ane, 15 Dec): Safari's seven days where they apply, space elsewhere when the
 * browser made no promise, and the device itself otherwise.
 */
import { describe, expect, it } from 'vitest';
import { isSafari, riskToWords, whereWordsAre, type RiskClues } from '../src/app/backup-risk';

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
    expect(whereWordsAre(clues({}))).toBe('Your words are only in Safari on this computer.');
    expect(riskToWords(clues({ kept: true }))).toBe('Safari deletes them if you don’t open HiLight for seven days.');
  });

  it('names the seven days in any browser tab on an iPhone, which all share Safari’s rule', () => {
    expect(riskToWords(clues({ userAgent: IPHONE_SAFARI, place: 'ios-browser', device: 'iPhone' }))).toBe('Safari deletes them if you don’t open HiLight for seven days.');
    expect(riskToWords(clues({ userAgent: IPHONE_CHROME, place: 'ios-browser', device: 'iPhone' }))).toBe('This browser deletes them if you don’t open HiLight for seven days.');
  });

  it('names the device, not the seven days, for HiLight on the Home Screen or in the Dock', () => {
    const home = clues({ userAgent: IPHONE_SAFARI, place: 'ios-home-screen', device: 'iPhone', standalone: true });
    expect(whereWordsAre(home)).toBe('Your words are only on this iPhone.');
    expect(riskToWords(home)).toBe('If this iPhone is lost or breaks, they are gone.');
    expect(riskToWords(clues({ standalone: true, kept: true }))).toBe('If this computer is lost or breaks, they are gone.');
  });

  it('names space for another browser that made no promise, and the device when it did', () => {
    const firefox = clues({ userAgent: WINDOWS_FIREFOX, device: 'Windows computer' });
    expect(whereWordsAre(firefox)).toBe('Your words are only in this browser on this computer.');
    expect(riskToWords(firefox)).toBe('This browser may delete them when this computer runs short of space.');
    expect(riskToWords({ ...firefox, kept: true })).toBe('If this computer is lost or breaks, they are gone.');
  });
});
