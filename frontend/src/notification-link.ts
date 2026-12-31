import { parseStayDates } from "./stay-types";

const known: Record<string, string> = {
  "/owner": "My listings & availability",
  "/owner-access": "Owner access",
  "/sales": "My purchase inquiries", "/owner/sales": "Property sale inquiries",
  "/moderation": "Reports & moderation",
  "/stays": "My stays", "/owner/stays": "Bookings for your properties",
  "/rentals": "My rental inquiries", "/owner/rentals": "Inquiries for your properties",
};
export function notificationLinkLabel(path: string | null | undefined): string | null {
  if (!path) return null;
  if (Object.hasOwn(known, path)) return known[path];
  const match = path.match(/^\/properties\/([1-9]\d*)(\?[^#]*)?$/);
  if (!match || !Number.isSafeInteger(Number(match[1]))) return null;
  if (match[2]) {
    const params = new URLSearchParams(match[2]);
    if (Array.from(params.keys()).some(key => !["check_in", "check_out", "guests"].includes(key)) || params.size !== 3 || !parseStayDates(params)) return null;
  }
  return "View listing";
}
