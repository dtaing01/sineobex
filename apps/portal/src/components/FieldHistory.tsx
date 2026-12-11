import type { Schemas } from '@sineobex/contract';
import { fieldValueText, historyFieldLabel, historyHow } from '@/app/(app)/patients/format';
import styles from '@/app/(app)/patients/patients.module.css';
import { formatDateTime } from '@/lib/labels';
import { StackedTable } from './StackedTable';

/**
 * Every recorded value of a chart's fields, old and new, with who, when and how (design 11.7,
 * 12.2). A row header names the field; wherever the columns' words don't fit, and below 640 px, each
 * row stacks, naming its columns (StackedTable).
 */
export function FieldHistory({
  entries,
  patientId,
  today,
  caption,
}: {
  entries: Schemas['FieldHistoryEntry'][];
  /** The chart's own record: entries on any other were made on a record merged into it. */
  patientId: string;
  today: string;
  caption: string;
}) {
  return (
    // First guess 640 px (none given): with usual values the page draws columns from there (688 px
    // with text spacing, 704 px for a seeded chart). With 18-letter names and long clinical words,
    // from 824 px (stacked again from 960 to 1056 px, where the navigation takes a column; 1224 px
    // spaced); with a one-word name, an email for a name or a pasted place, stacked at every width to
    // 1440 px.
    <StackedTable>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Old value</th>
          <th scope="col">New value</th>
          <th scope="col">Who</th>
          <th scope="col">When</th>
          <th scope="col">How</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={e.id}>
            <th scope="row">
              {historyFieldLabel(e.entity, e.field)}
              {e.entity === 'patient' && e.recordId !== patientId && (
                <span className={styles.meta}>On a record merged into this chart</span>
              )}
            </th>
            <td data-label="Old value">{fieldValueText(e.field, e.previousValue, today)}</td>
            <td data-label="New value">{fieldValueText(e.field, e.value, today)}</td>
            <td data-label="Who">
              {e.changedBy.displayName}
              {/* An admin's own correction is approved by its author: said once. */}
              {e.approvedBy && e.approvedBy.userId !== e.changedBy.userId && (
                <span className={styles.meta}>Approved by {e.approvedBy.displayName}</span>
              )}
            </td>
            <td data-label="When">{formatDateTime(e.deviceTime ?? e.recordedAt)}</td>
            <td data-label="How">{historyHow(e)}</td>
          </tr>
        ))}
      </tbody>
    </StackedTable>
  );
}
