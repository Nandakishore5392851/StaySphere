import { useEffect } from "react";
import { isKnownPage, normalizePagePath } from "./routing";

export const SITE_TITLE = "StaySphere — Properties for living and stays";
export const SITE_DESCRIPTION = "Find an apartment for sale, long-term rent, or a short stay. StaySphere — a place to rest, a space to live.";
export type PageMetadata = { title: string; description: string };

const pages: Record<string, [string, string]> = {
  "/owner-access": ["Owner access", "Request access to publish properties and track your decision."],
  "/admin/owner-access": ["Owner requests", "Administrator review of owner access requests."],
  "/help": ["How StaySphere works", "Guide to stays, on-site payment, rental and purchase inquiries, and publishing listings."],
  "/saved": ["Saved listings", "Review properties you saved for later."],
  "/stays": ["My stays", "View and manage your stay reservations."],
  "/rentals": ["My rental inquiries", "Track long-term rental inquiries and conversations with owners."],
  "/sales": ["My purchase inquiries", "Track property purchase inquiries and scheduled viewings."],
  "/owner/stays": ["Reservations for your properties", "Manage reservations, availability, and guest stays."],
  "/owner/rentals": ["Inquiries for your rentals", "Review rental inquiries and conversations with prospective tenants."],
  "/owner/sales": ["Purchase inquiries for your properties", "Review buyer inquiries and schedule property viewings."],
  "/owner/analytics": ["Listing analytics", "Track views and interest for your listings."],
  "/account/security": ["Account security", "Manage access and active sessions for your account."],
  "/account/notifications": ["Notifications", "View notifications about your reservations and inquiries."],
  "/forgot-password": ["Forgot password", "Request a password reset link for your StaySphere account."],
  "/reset-password": ["New password", "Set a new password for your StaySphere account."],
  "/verify-email": ["Email verification", "Verify the email address of your StaySphere account."],
  "/moderation": ["Listing moderation", "Review reports and manage listing publication."],
  "/booking": ["Space bookings", "Legacy hourly space reservation system."],
};

export function routeMetadata(pathname: string): PageMetadata {
  const path = normalizePagePath(pathname);
  if (!isKnownPage(path)) return { title: "Page not found | StaySphere", description: "Browse property listings or open your StaySphere account." };
  let page = pages[path];
  if (!page && /^\/owner\/properties\/[^/]+\/preview$/.test(path)) page = ["Listing preview", "Check how your listing looks before publishing."];
  if (!page && /^\/account\/reservations\/\d+$/.test(path)) page = ["Reservation details", "View and manage your space reservation."];
  if (!page && /^\/owner(?:\/|$)/.test(path)) page = ["Owner dashboard", "Manage your properties, listings, and reservations."];
  if (!page && /^\/account(?:\/|$)/.test(path)) page = ["My account", "View reservations and settings for your StaySphere account."];
  return page ? { title: `${page[0]} | StaySphere`, description: page[1] } : { title: SITE_TITLE, description: SITE_DESCRIPTION };
}

/** Only pathname/public listing facts enter metadata, never URL tokens or account data. */
export function usePageMetadata(metadata: PageMetadata | null) {
  const title = metadata?.title;
  const description = metadata?.description;
  useEffect(() => {
    if (title === undefined || description === undefined) return;
    const previousTitle = document.title;
    document.title = title;
    const cleanups = ([
      ["name", "description", description],
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
    ] as const).map(([attribute, key, content]) => {
      const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      const element = existing ?? document.createElement("meta");
      const previous = element.getAttribute("content");
      element.setAttribute(attribute, key);
      element.content = content;
      if (!existing) document.head.append(element);
      return () => {
        if (!existing) element.remove();
        else if (previous === null) element.removeAttribute("content");
        else element.content = previous;
      };
    });
    return () => { document.title = previousTitle; cleanups.forEach(cleanup => cleanup()); };
  }, [title, description]);
}
