/** ₹3,500 (paise only when present, e.g. ₹3,500.50). */
export const inr = (n: number) =>
  '₹' + (n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Salary is hidden in lists; full value only in an employee's details and in exports. */
export const MASK = '₹ ***00';

export const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';

export const dmy = (iso: string | null) =>
  iso
    ? new Date(iso + (iso.length === 10 ? 'T00:00' : '')).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const STATUS_LABEL: Record<string, string> = {
  present: 'Present',
  absent: 'Absent',
  half_day: 'Half Day',
  leave: 'Leave',
  generated: 'Generated',
  paid: 'Paid',
};

export const badge = (s: string) => `badge b-${s}`;

/** "14:05:00" → "14:05" (fallback when empty). */
export const hhmm = (t: string | null | undefined, empty = '—') => (t ? t.slice(0, 5) : empty);

export const GENDERS = ['Male', 'Female', 'Other'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
