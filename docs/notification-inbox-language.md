# Notification inbox language

The account notification view uses English for its heading, navigation,
read/dismiss controls, counts, pagination, loading and empty states. Links to the
legacy account tabs identify hourly reservations and resource favorites.
Notification timestamps use `en-US` formatting in the browser's timezone.

Load and mutation failures use controlled English guidance instead of raw backend
error text. Failed mutations preserve the notification and permit retry. Existing
read/dismiss APIs, pagination and property action links are unchanged.

Stored notification titles and messages are shown as received; this UI update does
not rewrite historical database content. The maintained dashboard interface uses
English copy. This document describes inbox behavior, not a multilingual localization
system.

Dashboard tests cover pagination, errors, read counts and bulk/individual removal.
Desktop guest and mobile owner browser flows verify reading, refreshing and following
stay links. No migration or configuration change is required.
