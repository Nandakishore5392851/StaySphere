from app.models.notification import Notification
from app.models.stay import Stay


def add_stay_notifications(db, stay: Stay, owner_id: int):
    """Queue both recipients in the caller's booking transaction; never commit here."""
    cancelled = stay.status == "cancelled"
    dates = f"{stay.check_in:%d.%m.%Y.} – {stay.check_out:%d.%m.%Y.}"
    amount = f"{stay.total_cents // 100}.{stay.total_cents % 100:02d} {stay.currency}"
    details = f"Reservation #{stay.id}: {stay.title}. {dates} ({stay.timezone})."
    for user_id, path, title, message in (
        (
            stay.user_id,
            "/stays",
            "Stay cancelled" if cancelled else "Stay confirmed",
            "Free cancellation has been confirmed."
            if cancelled
            else f"Total: {amount}. Payment at host.",
        ),
        (
            owner_id,
            "/owner/stays",
            "Guest cancelled reservation" if cancelled else "New apartment reservation",
            "The dates are available for booking again."
            if cancelled
            else (
                f"Guests: {stay.guests}. Total: {amount}. Payment at host."
            ),
        ),
    ):
        db.add(
            Notification(
                user_id=user_id,
                title=title,
                message=f"{details} {message}",
                action_path=path,
                deduplication_key=f"stay:{stay.id}:{stay.status}:user:{user_id}",
            )
        )
