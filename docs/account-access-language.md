# English account-access copy

The shared login/registration dialog uses English labels, instructions,
password-visibility controls, accessible names and submit/loading text. Header
sign-in, sign-up and sign-out actions and the configured Google option match.
Registration copy describes property reservations and inquiries rather than only
the legacy hourly-space product.

Email-login/registration failures use controlled English messages for invalid
credentials, existing accounts, forbidden access, input validation and service
failure. Rate-limit feedback preserves the localized retry duration. Unexpected
network/backend diagnostics are replaced with generic guidance. Errors are
announced through an alert inside the dialog; input and password-visibility reset
behavior remain unchanged. Email inputs advertise the email autocomplete hint.

Browser tests cover successful registration after a conflict, retained input,
login failure, desktop/mobile password visibility, keyboard focus, configured
Google navigation and the existing storefront flow. Unit tests cover controlled
error messages and retry durations. API contracts and account provisioning rules
are unchanged; this is not a new authentication system or full translation layer.

The product copy is English across account, dashboard and booking flows. This
document focuses on account-access behavior. No migration or new configuration is
required.
