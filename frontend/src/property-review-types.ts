export type PropertyReview = { id: number; rating: number; comment: string; created_at: string };
export type PropertyReviewInput = { rating: number; comment: string };
export type PropertyReviewPage = { items: PropertyReview[]; total: number; average_rating: number | null; has_next: boolean };
export type PropertyReviewSummary = {
  property_id: number;
  review_count: number;
  summary: string | null;
  pros: string[];
  cons: string[];
  cached: boolean;
  status: "ready" | "insufficient_reviews" | "unavailable";
};
