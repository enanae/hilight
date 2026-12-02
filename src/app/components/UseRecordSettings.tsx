import { useState } from 'preact/hooks';
import { LiveRegion } from './LiveRegion';
import { deleteUseRecord, downloadUseRecord, lastDays, minutesOf, setUseRecord, USE_COUNTS, useRecordOn, useRecordVersion } from '../use-record';
import { SettingsSection, SwitchRow } from './SettingsModal';

const DAYS_SHOWN = 7;

/** A short name of a day in two lines, so that seven columns fit a phone: "Mon" over "30". */
function dayName(date: string) {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const at = new Date(year, month - 1, day);
  return (
    <>
      <span class="use-record-weekday">{at.toLocaleDateString(undefined, { weekday: 'short' })}</span>
      <span class="use-record-date">{day}</span>
    </>
  );
}

/**
 * The use record (use-record.ts): a switch, the last seven days as a table, a
 * file of every day, and a way to delete it after one confirmation. Everything
 * said here is placeholder text, for the writer.
 */
export function UseRecordSettings() {
  useRecordVersion.value;
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const days = lastDays(DAYS_SHOWN);
  const value = (counts: (typeof days)[number]['counts'], id: (typeof USE_COUNTS)[number]['id']): number =>
    id === 'book-seconds' ? minutesOf(counts[id]) : (counts[id] ?? 0);
  const rows = USE_COUNTS.filter(({ id }) => days.some(({ counts }) => value(counts, id) > 0));

  return (
    <SettingsSection title="Use record">
      <SwitchRow
        label="Keep a record of my use"
        checked={useRecordOn.value}
        onChange={(on) => {
          setUseRecord(on);
          setConfirming(false);
        }}
        hint="Counts of actions each day, such as words marked or panels opened. Never words or text. Kept only in this browser, never sent anywhere, and not part of a backup."
      />
      {rows.length === 0 ? (
        <p class="setting-hint">
          {useRecordOn.value ? 'Nothing counted yet.' : 'Nothing is kept.'}
        </p>
      ) : (
        <div class="use-record-scroll" role="region" aria-label="Use record, last 7 days" tabIndex={0}>
          <table class="use-record-table">
            <thead>
              <tr>
                <th scope="col">Last 7 days</th>
                {days.map(({ date }) => (
                  <th scope="col" key={date}>
                    {dayName(date)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, label }) => (
                <tr key={id}>
                  <th scope="row">{label}</th>
                  {days.map(({ date, counts }) => {
                    const n = value(counts, id);
                    return <td key={date}>{n > 0 ? n : ''}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div class="setting-row">
        <LiveRegion text={confirming ? DELETE_QUESTION : saved !== null ? `Saved ${saved}.` : null} />
        <div class="setting-hint">
          {confirming ? DELETE_QUESTION : saved !== null ? `Saved ${saved}.` : ''}
          <span class="setting-actions">
            {confirming ? (
              <>
                <button
                  type="button"
                  class="popup-link"
                  onClick={() => {
                    deleteUseRecord();
                    setConfirming(false);
                    setSaved(null);
                  }}
                >
                  Delete
                </button>
                <button type="button" class="popup-link" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button type="button" class="popup-link" onClick={() => setSaved(downloadUseRecord())}>
                  Save as a file
                </button>
                <button type="button" class="popup-link" onClick={() => setConfirming(true)}>
                  Delete the record
                </button>
              </>
            )}
          </span>
        </div>
      </div>
    </SettingsSection>
  );
}

/** Placeholder text, for the writer. */
const DELETE_QUESTION = 'Delete every count? This cannot be undone.';
