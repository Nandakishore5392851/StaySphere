import PropertyReviews from "./PropertyReviews";
import SeasonalRateSummary from "./SeasonalRateSummary";
import PropertyViewTracker from "./PropertyViewTracker";
import StayTimes from "./StayTimes";
import type { StayDates } from "./stay-types";
import StayBooking from "./StayBooking";
import RentalInquiryForm from "./RentalInquiryForm";
import SaleInquiryForm from "./SaleInquiryForm";
import type { PropertyListing } from "./property-types";

export default function PropertyActions({ property, stayDates }: { property: PropertyListing; stayDates?: StayDates }) {
  return <>
    <PropertyViewTracker propertyId={property.id} />
    {property.offer_type === "short_stay" && <StayTimes {...property} />}
    {property.offer_type === "short_stay" && !property.booking_enabled && <SeasonalRateSummary rates={property.seasonal_rates} currency={property.currency} />}
    {property.offer_type === "long_term" && <RentalInquiryForm property={property} />}
    {property.offer_type === "sale" && <SaleInquiryForm property={property} />}
    {property.offer_type === "short_stay" && (property.booking_enabled ? <StayBooking property={property} initialDates={stayDates} /> : <p>Contact the host for availability and pricing. Online reservations are not enabled for this listing.</p>)}
    <a className="ph-outline" href={`mailto:${encodeURIComponent(property.contact_email)}?subject=${encodeURIComponent(`Property inquiry: ${property.title}`)}`}>Contact owner ↗</a>
    {property.offer_type === "short_stay" && <PropertyReviews propertyId={property.id} />}
  </>;
}
