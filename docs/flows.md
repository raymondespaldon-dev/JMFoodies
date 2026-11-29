# JMFoodies flows

Clean, simple, vertical. Each line is one step in order.

## Customer

```text
Home
  ↓  browse
Packages
  ↓  compare inclusions and per-person price
Booking
  ↓  choose package, menu, date, guests
Sign in
  ↓  required before submit
Submit request
  ↓  server recomputes price and writes atomically
Track booking
  ↓  reference and status
Account
     my bookings · notifications
```

## Admin

```text
Sign in
  ↓  admin role required
Dashboard
  ↓  snapshot of bookings and customers
Bookings
  ↓  review pending requests
Decision
  ↓  approve / reject → status change
Cancellations
  ↓  review customer requests
Availability
  ↓  block dates or time ranges
Catalog
  ↓  packages · food menu
Reports
  ↓  date range · CSV export
Settings
     business rules
```

## Gates

- Customer: sign-in is required only at submit; browsing is public.
- Admin: sign-in and `role = admin` are required for every admin page. RLS enforces this server-side; the UI check is only a convenience.
- Price authority: the browser never sends totals. `create_booking` recomputes from the catalog.
