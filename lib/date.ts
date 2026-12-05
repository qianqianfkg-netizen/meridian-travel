import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { zhCN } from "date-fns/locale";

export function isoDate(date: Date) {
  return format(date, "yyyy-MM-dd");
}

export function parseDate(value: string) {
  return parseISO(`${value}T12:00:00`);
}

export function addDaysIso(value: string, days: number) {
  return isoDate(addDays(parseDate(value), days));
}

export function countDays(start: string, end: string) {
  return (
    Math.max(0, differenceInCalendarDays(parseDate(end), parseDate(start))) + 1
  );
}

export function shortDate(value: string) {
  return format(parseDate(value), "M.d");
}

export function weekday(value: string) {
  return format(parseDate(value), "EEE", { locale: zhCN });
}

export function dayNumber(value: string) {
  return format(parseDate(value), "dd");
}

