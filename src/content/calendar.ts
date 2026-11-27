import { addMonths, format, getDaysInMonth, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export const archiveDay = (instant: Date) =>
  formatInTimeZone(instant, "Asia/Kolkata", "yyyy-MM-dd");
export function calendarMonth(month: string) {
  const firstDay = parseISO(month + "-01");
  return {
    days: getDaysInMonth(firstDay),
    shift: (by: number) => format(addMonths(firstDay, by), "yyyy-MM"),
  };
}
