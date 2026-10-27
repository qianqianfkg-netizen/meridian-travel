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

export function longDate(value: string) {
  return format(parseDate(value), "M月d日 EEEE", { locale: zhCN });
}

export function shortDate(value: string) {
  return format(parseDate(value), "M.d");
}

export function monthLabel(value: string) {
  return format(parseDate(value), "yyyy年M月", { locale: zhCN });
}

export function weekday(value: string) {
  return format(parseDate(value), "EEE", { locale: zhCN });
}

export function dayNumber(value: string) {
  return format(parseDate(value), "dd");
}

export function clockInZone(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function timeInZone(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function dateInZone(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
}

export function offsetLabel(timeZone: string, date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  });
  const part = formatter
    .formatToParts(date)
    .find((item) => item.type === "timeZoneName");
  return part?.value ?? "UTC";
}

export function minutesBetween(start: string, end: string) {
  const [startHour = 0, startMinute = 0] = start.split(":").map(Number);
  const [endHour = 0, endMinute = 0] = end.split(":").map(Number);
  return endHour * 60 + endMinute - (startHour * 60 + startMinute);
}
