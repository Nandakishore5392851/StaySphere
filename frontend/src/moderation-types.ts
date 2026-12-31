export const reportCategories = { misleading: "Inaccurate details", fraud: "Suspected fraud", inappropriate: "Inappropriate content", duplicate: "Duplicate listing", other: "Other" };
export const moderationLabels = { clear: "Publishing allowed", suspended: "Suspended", appealed: "Pending review", pending: "Pending review", dismissed: "Report closed without removal", action_taken: "Listing removed from public offer", hide: "Suspension", dismiss: "Report dismissed", appeal: "Owner review request", restore: "Suspension lifted", uphold: "Suspension upheld" };
export type ModerationCase = { id: number; title: string; state: "clear" | "suspended" | "appealed"; version: number; note: string; appeal: string; is_published: boolean };
export type ReportSnapshot = { title: string; description: string; city: string; offer_type: string; price_cents: number; currency: string };
export type PropertyReport = { snapshot: ReportSnapshot; id: number; property_id: number; category: keyof typeof reportCategories; details: string; status: "pending" | "dismissed" | "action_taken"; created_at: string; resolved_at: string | null; listing: ModerationCase };
export type ModerationEvent = { id: number; action: "hide" | "dismiss" | "appeal" | "restore" | "uphold"; note: string; version: number; created_at: string };
export type ModerationAction = { request_id: string; version: number; action: ModerationEvent["action"]; note: string };
export type ModerationPageData<T> = { items: T[]; total: number; has_next: boolean };
