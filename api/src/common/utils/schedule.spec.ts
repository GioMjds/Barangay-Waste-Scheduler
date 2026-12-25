import {
  addDays,
  confirmDeadline,
  manilaInstant,
  pickupDates,
  todayInManila,
} from './schedule.js';

describe('schedule', () => {
  it('pickupDates returns inclusive matching weekdays', () => {
    expect(pickupDates([2, 5], '2027-01-04', '2027-01-12')).toEqual([
      '2027-01-05',
      '2027-01-08',
      '2027-01-12',
    ]);
  });

  it('pickupDates includes both endpoints and treats 0 as Sunday', () => {
    // 2027-01-03 is a Sunday.
    expect(pickupDates([0], '2027-01-03', '2027-01-03')).toEqual([
      '2027-01-03',
    ]);
    expect(pickupDates([1], '2027-01-04', '2027-01-04')).toEqual([
      '2027-01-04',
    ]);
  });

  it('pickupDates returns [] for empty weekdays or an inverted range', () => {
    expect(pickupDates([], '2027-01-04', '2027-01-12')).toEqual([]);
    expect(pickupDates([1], '2027-01-12', '2027-01-04')).toEqual([]);
  });

  it('todayInManila uses the Manila date, not the UTC date', () => {
    // 16:30Z = 00:30 next day in Manila (UTC+8).
    expect(todayInManila(new Date('2027-01-04T16:30:00Z'))).toBe('2027-01-05');
    // Boundary: before 16:00Z still same Manila date, from 16:00Z next date.
    expect(todayInManila(new Date('2027-01-04T15:59:00Z'))).toBe('2027-01-04');
    expect(todayInManila(new Date('2027-01-04T16:00:00Z'))).toBe('2027-01-05');
  });

  it('addDays crosses month, year and leap boundaries', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); // 2028 is a leap year
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2027-01-05', 0)).toBe('2027-01-05');
  });

  it('manilaInstant interprets date+time as Asia/Manila (UTC+8)', () => {
    expect(manilaInstant('2027-01-05', '09:00').toISOString()).toBe(
      '2027-01-05T01:00:00.000Z',
    );
    expect(manilaInstant('2027-01-05', '00:00').toISOString()).toBe(
      '2027-01-04T16:00:00.000Z',
    );
  });

  it('confirmDeadline is window end + 2 hours, as an instant', () => {
    expect(confirmDeadline('2027-01-05', '09:00').toISOString()).toBe(
      '2027-01-05T03:00:00.000Z',
    );
    expect(confirmDeadline('2027-01-05', '23:30').toISOString()).toBe(
      '2027-01-05T17:30:00.000Z',
    );
  });
});
