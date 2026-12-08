const CORE_HOUR = 60 * 60 * 1000;
const CORE_DAY = 24 * CORE_HOUR;
const CORE_SAST = 2 * CORE_HOUR;
const CORE_RULESET = '1.1';
const coreCalendar = { timezone: 'Africa/Johannesburg', weekdays: [1, 2, 3, 4, 5], opens: 8, closes: 17 };
const coreOpenDay = (calendar, day) => calendar.weekdays.includes(new Date(day * CORE_DAY).getUTCDay());
const coreDay = time => Math.floor((time + CORE_SAST) / CORE_DAY);
const coreDayStart = day => day * CORE_DAY - CORE_SAST;

function coreWorking(calendar, from, to) {
  if (to <= from) return 0;
  let total = 0;
  for (let day = coreDay(from); day <= coreDay(to); day++) {
    if (!coreOpenDay(calendar, day)) continue;
    const start = coreDayStart(day);
    total += Math.max(0, Math.min(to, start + calendar.closes * CORE_HOUR) - Math.max(from, start + calendar.opens * CORE_HOUR));
  }
  return total;
}

function coreAddWorking(calendar, time, duration) {
  if (!duration) return time;
  let day = coreDay(time);
  for (;;) {
    if (coreOpenDay(calendar, day)) {
      const start = coreDayStart(day);
      const cursor = Math.max(time, start + calendar.opens * CORE_HOUR);
      const available = Math.max(0, start + calendar.closes * CORE_HOUR - cursor);
      if (available >= duration) return cursor + duration;
      duration -= available;
    }
    day++;
  }
}

function coreSubtractWorking(calendar, time, duration) {
  let day = coreDay(time);
  for (;;) {
    if (coreOpenDay(calendar, day)) {
      const start = coreDayStart(day);
      const cursor = Math.min(time, start + calendar.closes * CORE_HOUR);
      const available = Math.max(0, cursor - (start + calendar.opens * CORE_HOUR));
      if (available >= duration) return cursor - duration;
      duration -= available;
    }
    day--;
  }
}

const corePlayableAt = (s, when) =>
  when >= s.starts && when < s.ends && coreWorking(s.calendar, when, when + 1) > 0 &&
  !s.pauses.some(pause => when >= pause.start && when < (pause.end ?? Infinity));

function coreMoment(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= Date.UTC(2020, 0, 1) && value <= Date.UTC(2100, 0, 1)) return value;
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
    const parsed = Date.parse(value);
    if (Number.isSafeInteger(parsed) && parsed >= Date.UTC(2020, 0, 1) && parsed <= Date.UTC(2100, 0, 1)) return parsed;
  }
  throw error(400, 'Enter a valid date and time.');
}

function coreCalendarInput(input, test = false) {
  const opens = int(input.opens ?? (test ? 8 : 9), test ? 0 : 7, 12, 'Start hour');
  const closes = int(input.closes ?? 17, 13, test ? 24 : 20, 'End hour');
  return {...coreCalendar, opens, closes, weekdays:test && input.everyDay ? [0,1,2,3,4,5,6] : coreCalendar.weekdays};
}

function coreCutoff(s, hours) {
  return coreSubtractWorking(s.calendar, s.ends, (hours + 2) * CORE_HOUR);
}
