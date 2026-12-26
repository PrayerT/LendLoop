export const categories = [
  "Power tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Workshop",
  "Other",
] as const;
export const conditions = ["Like new", "Good", "Well used"] as const;
export const dayMs = 86_400_000;
export const day = (time = Date.now()) =>
  new Date(time).toISOString().slice(0, 10);
export type Interval = { start: string; end: string };
export type Status =
  "pending" | "approved" | "declined" | "cancelled" | "returned";
export type Listing = {
  name: string;
  category: string;
  condition: string;
  description: string;
  available: boolean;
};
export const overlap = (a: Interval, b: Interval) =>
  a.start <= b.end && b.start <= a.end;
export const validDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  day(Date.parse(d)) === d;
export function rangeError(r: Interval, today: string) {
  if (!validDate(r.start) || !validDate(r.end))
    return "Use a real start and end date.";
  if (r.start < today || r.end < r.start)
    return "Start today or later and finish on or after the start date.";
  if (Date.parse(r.end) - Date.parse(r.start) >= 30 * dayMs)
    return "Please request at most 30 days at a time.";
  if (Date.parse(r.start) - Date.parse(today) > 365 * dayMs)
    return "Request a start date within one year.";
}
export function listingError(item: Listing) {
  if (!item.name.trim() || item.name.trim().length > 60)
    return "Enter a tool name of 1–60 characters.";
  if (!item.description.trim() || item.description.trim().length > 300)
    return "Describe the tool in 1–300 characters.";
  if (
    !categories.some((c) => c === item.category) ||
    !conditions.some((c) => c === item.condition)
  )
    return "Choose a listed category and condition.";
}
export const activeToday = (
  loans: (Interval & { status: Status })[],
  today: string,
) => loans.some((l) => l.status === "approved" && l.start <= today);
