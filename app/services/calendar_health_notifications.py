from app.models.notification import Notification

PROBLEMS = {
    "conflict": "Dates overlap with existing occupancy.",
    "fetch_error": "Calendar could not be fetched or its format is unsupported.",
    "key_error": (
        "The saved link could not be decrypted. "
        "Reconnect the source or contact an administrator."
    ),
    "blocked_empty": (
        "An empty calendar would remove all blocks from this source, "
        "so the import was stopped."
    ),
}


def add_calendar_health_notification(db, row, previous_status):
    """Use the caller's connection lock and transaction; never commit separately."""
    status = row.last_status
    if status == previous_status:
        return
    recovered = status == "applied" and previous_status in PROBLEMS
    if status not in PROBLEMS and not recovered:
        return
    # IDs and fixed text only: provider URLs, source names and guest data stay out.
    detail = (
        "Automatic import is working again. Please check the updated occupancy."
        if recovered
        else f"{PROBLEMS[status]} Previous blocks have been preserved."
    )
    db.add(
        Notification(
            user_id=row.owner_id,
            title="Calendar is refreshing again"
            if recovered
            else "Check occupancy calendar",
            message=(
                f"Listing #{row.property_id}, source #{row.source_id}: {detail} "
                "Open Occupancy in your listings dashboard, "
                "then open the source and automatic refresh."
            ),
            action_path="/owner",
        )
    )
