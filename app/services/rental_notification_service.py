from datetime import timezone

from app.models.notification import Notification


def add_rental_notification(db, inquiry, actor_id, action, *, sale=False):
    """Persist milestone notifications in the inquiry's existing transaction."""
    titles = {
        "created": "New long-term rental inquiry",
        "propose": "Viewing time proposed",
        "confirm": "Viewing confirmed",
        "decline": "Proposed time declined",
        "close": "Rental inquiry closed",
        "withdraw": "Tenant withdrew inquiry",
    }
    owner = actor_id != inquiry.owner_id
    if sale:
        titles.update(
            created="New purchase inquiry",
            close="Purchase inquiry closed",
            withdraw="Buyer withdrew inquiry",
        )
    path = "/sales" if sale else "/rentals"
    prefix = "sale" if sale else "rental"
    recipient = inquiry.owner_id if owner else inquiry.user_id
    message = f"Inquiry #{inquiry.id}: {inquiry.title}."
    if action in {"propose", "confirm"} and inquiry.viewing_at:
        viewing = inquiry.viewing_at
        if viewing.tzinfo is None:
            viewing = viewing.replace(tzinfo=timezone.utc)
        message += f" Time: {viewing.astimezone(timezone.utc):%d.%m.%Y. %H:%M} UTC."
    message += " Open your inquiries for details and next steps."
    db.add(
        Notification(
            user_id=recipient,
            title=titles[action],
            message=message,
            action_path=f"/owner{path}" if owner else path,
            deduplication_key=(
                f"{prefix}:{inquiry.id}:{inquiry.version}:{action}:user:{recipient}"
            ),
        )
    )
