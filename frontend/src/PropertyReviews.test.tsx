import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";
import PropertyReviews from "./PropertyReviews";
import StayReview from "./StayReview";

vi.mock("./api", () => ({ api: { propertyReviews: vi.fn(), propertyReviewSummary: vi.fn(), stayReview: vi.fn(), createPropertyReview: vi.fn() }, ApiError: class extends Error {} }));
const review = { id: 1, rating: 4, comment: "Clean apartment in an excellent location.", created_at: "2030-01-02T12:00:00Z" };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.propertyReviewSummary).mockResolvedValue({
    property_id: 7,
    review_count: 0,
    summary: null,
    pros: [],
    cons: [],
    cached: false,
    status: "unavailable",
  });
});

it("loads public reviews on demand and paginates with the server aggregate", async () => {
  vi.mocked(api.propertyReviews).mockResolvedValue({ items: [review], total: 11, average_rating: 4.5, has_next: true });
  const user = userEvent.setup(); render(<PropertyReviews propertyId={7} />);
  expect(api.propertyReviews).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Show guest reviews" }));
  expect(await screen.findByText(/Average rating: 4\.5/)).toBeVisible();
  expect(screen.getByText(review.comment)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Next reviews" }));
  await waitFor(() => expect(api.propertyReviews).toHaveBeenLastCalledWith(7, 10, expect.any(AbortSignal)));
});

it("retries a failed review listing and renders comments as plain text", async () => {
  vi.mocked(api.propertyReviews).mockRejectedValueOnce(new Error("network")).mockResolvedValue({ items: [{ ...review, comment: "<script>alert('x')</script>" }], total: 1, average_rating: 4, has_next: false });
  const user = userEvent.setup(); const { container } = render(<PropertyReviews propertyId={7} />);
  await user.click(screen.getByRole("button", { name: "Show guest reviews" }));
  await user.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText("<script>alert('x')</script>")).toBeVisible();
  expect(container.querySelector("script")).toBeNull();
});

it("preserves review text for a safe retry and displays the saved review", async () => {
  vi.mocked(api.stayReview).mockResolvedValue(null);
  vi.mocked(api.createPropertyReview).mockRejectedValueOnce(new Error("network")).mockResolvedValue(review);
  const user = userEvent.setup(); render(<StayReview stayId={9} />);
  await user.click(screen.getByRole("button", { name: "Rate stay / my review" }));
  await user.selectOptions(await screen.findByLabelText("Rating"), "4");
  await user.click(screen.getByRole("button", { name: "Publish review" }));
  expect(screen.getByLabelText("Comment")).toHaveFocus();
  expect(screen.getByLabelText("Comment")).toHaveAccessibleDescription(/Enter a comment between 10 and 2000/);
  expect(api.createPropertyReview).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Comment"), review.comment);
  await user.click(screen.getByRole("button", { name: "Publish review" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Comment")).toHaveValue(review.comment);
  await user.click(screen.getByRole("button", { name: "Publish review" }));
  expect(await screen.findByText("Your rating: 4 / 5")).toBeVisible();
  expect(api.createPropertyReview).toHaveBeenNthCalledWith(1, 9, { rating: 4, comment: review.comment });
  expect(api.createPropertyReview).toHaveBeenNthCalledWith(2, 9, { rating: 4, comment: review.comment });
  expect(screen.queryByRole("button", { name: "Publish review" })).not.toBeInTheDocument();
});

it("opens an existing review without offering another submission", async () => {
  vi.mocked(api.stayReview).mockResolvedValue(review);
  const user = userEvent.setup(); render(<StayReview stayId={9} />);
  await user.click(screen.getByRole("button", { name: "Rate stay / my review" }));
  expect(await screen.findByText(review.comment)).toBeVisible();
  expect(screen.queryByLabelText("Rating")).not.toBeInTheDocument();
});

it("loads and renders the AI review summary when 3 or more reviews exist", async () => {
  vi.mocked(api.propertyReviews).mockResolvedValue({ items: [review], total: 3, average_rating: 4.7, has_next: false });
  vi.mocked(api.propertyReviewSummary).mockResolvedValue({
    property_id: 7,
    review_count: 3,
    summary: "Guests praised cleanliness and central location.",
    pros: ["Great location", "Very clean"],
    cons: ["Street noise at night"],
    cached: true,
    status: "ready",
  });
  const user = userEvent.setup(); render(<PropertyReviews propertyId={7} />);
  await user.click(screen.getByRole("button", { name: "Show guest reviews" }));
  expect(await screen.findByText("AI Review Summary")).toBeVisible();
  expect(screen.getByText("Guests praised cleanliness and central location.")).toBeVisible();
  expect(screen.getByText("+ Great location")).toBeVisible();
  expect(screen.getByText("- Street noise at night")).toBeVisible();
});
