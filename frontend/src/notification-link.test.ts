import { expect, it } from "vitest";
import { notificationLinkLabel } from "./notification-link";

it("permits known account destinations and strictly internal listing URLs", () => {
  expect(notificationLinkLabel("/owner")).toBe("My listings & availability");
  expect(notificationLinkLabel("/owner/stays")).toBe("Bookings for your properties");
  expect(notificationLinkLabel("/properties/7")).toBe("View listing");
  expect(notificationLinkLabel("/properties/7?check_in=2030-10-01&check_out=2030-10-04&guests=2")).toBe("View listing");
  for (const value of [null, "//evil.example", "https://evil.example", "javascript:alert(1)", "/properties/0", "/properties/7/extra", "/properties/9007199254740992", "/properties/7?next=https://evil.example", "/properties/7?check_in=bad", "/properties/7#evil"]) expect(notificationLinkLabel(value)).toBeNull();
});
