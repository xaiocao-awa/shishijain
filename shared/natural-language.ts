import { formatLocalDate, isValidDate, isValidTime, parseLocalDateTime } from './date';
import type { RepeatRule } from './types';

export interface ParsedQuickSchedule {
  date: string;
  startTime: string;
  endTime?: string;
  title: string;
  note: string;
  repeat: RepeatRule;
  repeatDays: number[];
  repeatUntil: string;
  reminderMinutes: number;
  recognized: {
    date: boolean;
    time: boolean;
    endTime: boolean;
    repeat: boolean;
    reminder: boolean;
    note: boolean;
  };
}

export interface ParseScheduleOptions {
  now?: Date;
  defaultDate?: string;
  defaultStartTime?: string;
  defaultReminderMinutes?: number;
}

interface DateMatch {
  date: string;
  start: number;
  end: number;
}

const WEEKDAY: Record<string, number> = {
  日: 0, 天: 0,
  一: 1, 壹: 1,
  二: 2, 贰: 2, 貳: 2, 两: 2, 兩: 2,
  三: 3, 叁: 3, 參: 3,
  四: 4, 肆: 4,
  五: 5, 伍: 5,
  六: 6, 陆: 6, 陸: 6,
  七: 7, 柒: 7,
  八: 8, 捌: 8,
  九: 9, 玖: 9,
};
const CHINESE_DIGIT: Record<string, number> = {
  零: 0, 〇: 0, '○': 0,
  一: 1, 壹: 1,
  二: 2, 贰: 2, 貳: 2, 两: 2, 兩: 2,
  三: 3, 叁: 3, 參: 3, 叄: 3,
  四: 4, 肆: 4,
  五: 5, 伍: 5,
  六: 6, 陆: 6, 陸: 6,
  七: 7, 柒: 7,
  八: 8, 捌: 8,
  九: 9, 玖: 9,
};
const CHINESE_UNIT: Record<string, number> = {
  十: 10, 拾: 10,
  百: 100, 佰: 100,
  千: 1000, 仟: 1000,
};
const CHINESE_DIGITS = '零〇○一二两三四五六七八九壹贰叁肆伍陆柒捌玖';
const CHINESE_NUMBER_CHARS = `${CHINESE_DIGITS}十拾百佰千仟`;
const CHINESE_NUMBER = `[${CHINESE_NUMBER_CHARS}]{1,8}`;
const TIME_NUMBER = `(?:\\d{1,2}|${CHINESE_NUMBER})`;

const atMidnight = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const isSameDate = (left: Date, right: Date): boolean => left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate();

function chineseNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  const normalized = raw.replace(/廿/g, '二十').replace(/卅/g, '三十');
  const chars = [...normalized];
  if (chars.every((char) => CHINESE_DIGIT[char] !== undefined)) {
    return Number(chars.map((char) => CHINESE_DIGIT[char]).join(''));
  }

  let total = 0;
  let section = 0;
  let current = 0;
  for (const char of chars) {
    if (CHINESE_DIGIT[char] !== undefined) {
      current = CHINESE_DIGIT[char];
      continue;
    }
    const unit = CHINESE_UNIT[char];
    if (unit) {
      section += (current || 1) * unit;
      current = 0;
    }
  }
  return total + section + current;
}

function buildDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function replaceRange(value: string, start: number, end: number): string {
  return `${value.slice(0, start)}${' '.repeat(Math.max(0, end - start))}${value.slice(end)}`;
}

function startOfWeekMonday(date: Date): Date {
  const offset = (date.getDay() + 6) % 7;
  return addDays(atMidnight(date), -offset);
}

function matchWeekday(working: string, now: Date): DateMatch | null {
  const base = atMidnight(now);
  const nextTwoWeeks = /下下周(?:周|星期|礼拜)?([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);
  if (nextTwoWeeks) {
    const offset = (WEEKDAY[nextTwoWeeks[1]] + 6) % 7;
    const date = addDays(startOfWeekMonday(base), 14 + offset);
    return { date: formatLocalDate(date), start: nextTwoWeeks.index, end: nextTwoWeeks.index + nextTwoWeeks[0].length };
  }
  const nextWeek = /下(?:个)?(?:周|星期|礼拜)([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);
  if (nextWeek) {
    const offset = (WEEKDAY[nextWeek[1]] + 6) % 7;
    const date = addDays(startOfWeekMonday(base), 7 + offset);
    return { date: formatLocalDate(date), start: nextWeek.index, end: nextWeek.index + nextWeek[0].length };
  }
  const thisWeek = /(?:本|这)(?:个)?(?:周|星期|礼拜)([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);
  if (thisWeek) {
    const offset = (WEEKDAY[thisWeek[1]] + 6) % 7;
    const date = addDays(startOfWeekMonday(base), offset);
    return { date: formatLocalDate(date), start: thisWeek.index, end: thisWeek.index + thisWeek[0].length };
  }
  const weekday = /(?:周|星期|礼拜)([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);
  if (weekday) {
    const target = WEEKDAY[weekday[1]];
    const current = base.getDay();
    const difference = (target - current + 7) % 7;
    const date = addDays(base, difference);
    return { date: formatLocalDate(date), start: weekday.index, end: weekday.index + weekday[0].length };
  }
  return null;
}

function matchCalendarDate(working: string, now: Date): DateMatch | null {
  const chineseFull = new RegExp(`(${CHINESE_NUMBER})\\s*年\\s*(${CHINESE_NUMBER})\\s*月\\s*(${CHINESE_NUMBER})\\s*[日号號]?`).exec(working);
  if (chineseFull) {
    const year = chineseNumber(chineseFull[1]);
    const month = chineseNumber(chineseFull[2]);
    const day = chineseNumber(chineseFull[3]);
    if (year !== null && month !== null && day !== null) {
      const date = buildDate(year, month, day);
      if (date) return { date: formatLocalDate(date), start: chineseFull.index, end: chineseFull.index + chineseFull[0].length };
    }
  }

  const full = /(\d{4})\s*[年/-]\s*(\d{1,2})\s*[月/-]\s*(\d{1,2})\s*[日号]?/.exec(working);
  if (full) {
    const date = buildDate(Number(full[1]), Number(full[2]), Number(full[3]));
    if (date) return { date: formatLocalDate(date), start: full.index, end: full.index + full[0].length };
  }

  const monthDayForms = [
    new RegExp(`(${CHINESE_NUMBER})\\s*月\\s*(${CHINESE_NUMBER})\\s*[日号號]?`),
    new RegExp(`(${CHINESE_NUMBER})\\s*月\\s*(\\d{1,2})\\s*[日号號]?`),
    new RegExp(`(\\d{1,2})\\s*月\\s*(${CHINESE_NUMBER})\\s*[日号號]?`),
  ];
  for (const pattern of monthDayForms) {
    const monthDay = pattern.exec(working);
    if (!monthDay) continue;
    const month = chineseNumber(monthDay[1]);
    const day = chineseNumber(monthDay[2]);
    if (month === null || day === null) continue;
    let date = buildDate(now.getFullYear(), month, day);
    if (date) {
      if (atMidnight(date) < atMidnight(now)) date = buildDate(now.getFullYear() + 1, month, day);
      if (date) return { date: formatLocalDate(date), start: monthDay.index, end: monthDay.index + monthDay[0].length };
    }
  }

  const monthDay = /(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/.exec(working);
  if (monthDay) {
    let date = buildDate(now.getFullYear(), Number(monthDay[1]), Number(monthDay[2]));
    if (date) {
      if (atMidnight(date) < atMidnight(now)) date = buildDate(now.getFullYear() + 1, Number(monthDay[1]), Number(monthDay[2]));
      if (date) return { date: formatLocalDate(date), start: monthDay.index, end: monthDay.index + monthDay[0].length };
    }
  }

  const slashDate = /(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})(?!\d)/.exec(working);
  if (slashDate && !working.slice(slashDate.index, slashDate.index + slashDate[0].length).includes(':')) {
    let date = buildDate(now.getFullYear(), Number(slashDate[1]), Number(slashDate[2]));
    if (date) {
      if (atMidnight(date) < atMidnight(now)) date = buildDate(now.getFullYear() + 1, Number(slashDate[1]), Number(slashDate[2]));
      if (date) return { date: formatLocalDate(date), start: slashDate.index, end: slashDate.index + slashDate[0].length };
    }
  }

  const nextMonth = /下个?月\s*(\d{1,2})\s*[日号]?/.exec(working);
  if (nextMonth) {
    const monthIndex = now.getMonth() + 1;
    const date = buildDate(now.getFullYear() + Math.floor(monthIndex / 12), (monthIndex % 12) + 1, Number(nextMonth[1]));
    if (date) return { date: formatLocalDate(date), start: nextMonth.index, end: nextMonth.index + nextMonth[0].length };
  }

  const thisMonth = /(?:本|这个)月\s*(\d{1,2})\s*[日号]?/.exec(working);
  if (thisMonth) {
    const date = buildDate(now.getFullYear(), now.getMonth() + 1, Number(thisMonth[1]));
    if (date) return { date: formatLocalDate(date), start: thisMonth.index, end: thisMonth.index + thisMonth[0].length };
  }

  const relative = /(大后天|后天|明天|明日|今天|今日)/.exec(working);
  if (relative) {
    const offsets: Record<string, number> = { 大后天: 3, 后天: 2, 明天: 1, 明日: 1, 今天: 0, 今日: 0 };
    return { date: formatLocalDate(addDays(now, offsets[relative[1]])), start: relative.index, end: relative.index + relative[0].length };
  }

  return matchWeekday(working, now);
}

function findDate(working: string, now: Date): DateMatch | null {
  // Specific calendar forms take priority over a weekday mention inside the same sentence.
  return matchCalendarDate(working, now);
}

function cleanTitle(value: string): string {
  let title = value.replace(/\s+/g, ' ').trim();
  title = title.replace(/^[\s,，。；;、:：\-—]+|[\s,，。；;、:：\-—]+$/g, '');
  for (let index = 0; index < 2; index += 1) {
    title = title.replace(/^(?:请|麻烦|帮我|帮忙|记得|提醒我|安排|添加|新增|加一个|加个|新增一个|给我)\s*/g, '');
  }
  title = title.replace(/\s*(?:提醒我|谢谢提醒|谢谢)$/g, '');
  return title.replace(/^[\s,，。；;、:：\-—]+|[\s,，。；;、:：\-—]+$/g, '');
}

function parseTime(match: RegExpExecArray, startPeriod = ''): { hour: number; minute: number } | null {
  const hourValue = chineseNumber(match[2]);
  if (hourValue === null) return null;
  const period = match[1] || startPeriod;
  let hour = hourValue;
  if (period === '下午' || period === '傍晚' || period === '晚上' || period === '夜里') {
    if (hour < 12) hour += 12;
  } else if (period === '中午') {
    if (hour > 0 && hour < 11) hour += 12;
  } else if (period === '凌晨' && hour === 12) {
    hour = 0;
  }
  if (hour > 23) return null;

  let minute = 0;
  if (match[3] === '半') minute = 30;
  else if (match[3] === '一刻') minute = 15;
  else if (match[3] === '三刻') minute = 45;
  else if (match[4]) minute = chineseNumber(match[4]) ?? 0;
  if (minute > 59) return null;
  return { hour, minute };
}

const toTime = (hour: number, minute: number): string => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

function extractNote(input: string): { body: string; note: string } {
  const match = /(?:[,，;；]\s*)?(?:备注|附注)\s*[：:]?\s*([\s\S]+)$/.exec(input);
  if (!match) return { body: input, note: '' };
  return { body: input.slice(0, match.index).trim(), note: match[1].trim().replace(/^[,，;；\s]+/, '') };
}

export function parseQuickSchedule(input: string, options: ParseScheduleOptions = {}): ParsedQuickSchedule | null {
  const original = input.trim();
  if (!original) return null;
  const now = options.now ?? new Date();
  const defaultDate = options.defaultDate && isValidDate(options.defaultDate) ? options.defaultDate : formatLocalDate(now);
  const defaultStartTime = options.defaultStartTime && isValidTime(options.defaultStartTime) ? options.defaultStartTime : '09:00';
  const defaultReminder = Math.min(1440, Math.max(0, Math.round(options.defaultReminderMinutes ?? 0)));

  let working = original
    .replace(/廿/g, '二十')
    .replace(/卅/g, '三十')
    .replace(/明晚/g, '明天晚上')
    .replace(/今晚/g, '今天晚上')
    .replace(/明早|明晨/g, '明天早上')
    .replace(/今早|今晨/g, '今天早上')
    .replace(/后晚/g, '后天晚上');

  const { body, note } = extractNote(working);
  working = body;
  const recognizedNote = Boolean(note);

  let repeat: RepeatRule = 'none';
  let repeatDays: number[] = [];
  let repeatMatched = false;

  const consumeRange = (start: number, end: number) => {
    working = replaceRange(working, start, end);
  };
  const consumeMatch = (match: RegExpExecArray | null) => {
    if (!match) return;
    consumeRange(match.index, match.index + match[0].length);
  };

  const weekdayRange = /(?:每(?:个)?(?:周|星期|礼拜)|周|星期|礼拜)\s*([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])\s*(?:到|至|-)\s*(?:周|星期|礼拜)?\s*([一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);
  const weekdaysOnly = /(?:每个工作日|每工作日|每个礼拜工作日|工作日)/.exec(working);
  const weekend = /每(?:个)?(?:周末|周末)/.exec(working);
  const weekly = /每(?:个)?(?:周|星期|礼拜)\s*([一二三四五六日天壹贰叁肆伍陆柒捌玖拾](?:\s*[、,，和及]?\s*[一二三四五六日天壹贰叁肆伍陆柒捌玖拾])*)/.exec(working);
  const daily = /(?:每天|每日|天天)/.exec(working);
  const everyWeek = /每(?:个)?(?:周|星期|礼拜)(?!\s*[一二三四五六日天壹贰叁肆伍陆柒捌玖拾])/.exec(working);

  if (weekdayRange) {
    const start = WEEKDAY[weekdayRange[1]];
    const end = WEEKDAY[weekdayRange[2]];
    repeatDays = start <= end ? Array.from({ length: end - start + 1 }, (_, index) => start + index) : [...Array.from({ length: 7 - start }, (_, index) => start + index), ...Array.from({ length: end + 1 }, (_, index) => index)];
    repeat = repeatDays.length === 5 && repeatDays.every((day) => day >= 1 && day <= 5) ? 'weekdays' : 'custom';
    repeatMatched = true;
    consumeMatch(weekdayRange);
  } else if (weekdaysOnly) {
    repeat = 'weekdays';
    repeatMatched = true;
    consumeMatch(weekdaysOnly);
  } else if (weekend) {
    repeat = 'custom';
    repeatDays = [0, 6];
    repeatMatched = true;
    consumeMatch(weekend);
  } else if (weekly) {
    repeatDays = [...new Set([...weekly[1]].map((char) => WEEKDAY[char]).filter((day): day is number => day !== undefined))].sort();
    repeat = repeatDays.length === 5 && repeatDays.every((day) => day >= 1 && day <= 5) ? 'weekdays' : 'custom';
    repeatMatched = true;
    consumeMatch(weekly);
  } else if (daily) {
    repeat = 'daily';
    repeatMatched = true;
    consumeMatch(daily);
  } else if (everyWeek) {
    repeat = 'custom';
    repeatDays = [now.getDay()];
    repeatMatched = true;
    consumeMatch(everyWeek);
  }

  let repeatUntil = '';
  if (repeat !== 'none') {
    const until = /(?:持续到|一直到|直到|截止到|截止至|截止|到|至)\s*((?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}\s*[日号]?|\d{1,2}\s*[/-]\s*\d{1,2})/.exec(working);
    if (until) {
      const parsedUntil = findDate(until[1], now);
      if (parsedUntil) {
        repeatUntil = parsedUntil.date;
        consumeMatch(until);
      }
    }
  }

  const dateMatch = findDate(working, now);
  let date = dateMatch?.date ?? defaultDate;
  let dateInferred = false;
  if (dateMatch) consumeRange(dateMatch.start, dateMatch.end);

  if (repeatMatched && repeat !== 'none' && !dateMatch) {
    if (repeat === 'custom' && repeatDays.length > 0) {
      const base = parseLocalDateTime(defaultDate, '00:00');
      for (let offset = 0; offset < 7; offset += 1) {
        const candidate = addDays(base, offset);
        if (repeatDays.includes(candidate.getDay())) {
          date = formatLocalDate(candidate);
          dateInferred = true;
          break;
        }
      }
    } else if (repeat === 'weekdays') {
      const base = parseLocalDateTime(defaultDate, '00:00');
      if (base.getDay() === 0 || base.getDay() === 6) {
        date = formatLocalDate(addDays(base, base.getDay() === 0 ? 1 : 2));
        dateInferred = true;
      }
    }
  }

  let reminderMinutes = defaultReminder;
  let reminderMatched = false;
  const reminder = new RegExp(`提前\\s*(半|\\d{1,3}|${CHINESE_NUMBER})\\s*(?:个)?\\s*(小时|钟头|分钟|分)\\s*(?:提醒我?|叫我)?`).exec(working);
  if (reminder) {
    const amount = reminder[1] === '半' ? 0.5 : chineseNumber(reminder[1]);
    if (amount !== null) {
      reminderMinutes = Math.min(1440, Math.max(0, Math.round(amount * (reminder[2] === '小时' || reminder[2] === '钟头' ? 60 : 1))));
      reminderMatched = true;
      consumeMatch(reminder);
    }
  } else {
    const early = /提前\s*(?:一点|一会儿)?\s*(?:提醒)?/.exec(working);
    if (early && early[0].includes('提醒')) {
      reminderMatched = true;
      consumeMatch(early);
    }
  }

  const timeRegex = new RegExp(`(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里)?\\s*(${TIME_NUMBER})\\s*(?:[:：点时])\\s*(?:(半|一刻|三刻|整)|(${TIME_NUMBER})\\s*分?)?`, 'g');
  const matches = [...working.matchAll(timeRegex)];
  let startTime = defaultStartTime;
  let endTime: string | undefined;
  let timeMatched = false;
  let endMatched = false;

  if (matches.length > 0) {
    const first = matches[0];
    const firstTime = parseTime(first);
    if (firstTime) {
      startTime = toTime(firstTime.hour, firstTime.minute);
      timeMatched = true;
      let lastEnd = first.index! + first[0].length;
      if (matches[1]) {
        const between = working.slice(first.index! + first[0].length, matches[1].index);
        if (/^\s*(?:到|至|~|～|-|—|–)\s*$/.test(between)) {
          const secondTime = parseTime(matches[1]);
          if (secondTime) {
            let endHour = secondTime.hour;
            let endMinute = secondTime.minute;
            if (!matches[1][1] && endHour < firstTime.hour && endHour < 12) endHour += 12;
            if (endHour > 23) endHour -= 12;
            const second = toTime(endHour, endMinute);
            if (second > startTime) {
              endTime = second;
              endMatched = true;
              lastEnd = matches[1].index! + matches[1][0].length;
            }
          }
        }
      }
      working = replaceRange(working, first.index!, lastEnd);
    }
  }

  const title = cleanTitle(working);
  if (repeat !== 'none' && repeatDays.length === 0) {
    repeatDays = [parseLocalDateTime(date, '00:00').getDay()];
  }

  return {
    date,
    startTime,
    endTime,
    title,
    note,
    repeat,
    repeatDays: repeat === 'custom' ? repeatDays : [],
    repeatUntil,
    reminderMinutes,
    recognized: {
      date: Boolean(dateMatch || dateInferred),
      time: timeMatched,
      endTime: endMatched,
      repeat: repeatMatched,
      reminder: reminderMatched,
      note: recognizedNote,
    },
  };
}
