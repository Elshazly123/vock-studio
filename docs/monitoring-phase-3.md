# Phase 3 – incident monitoring and independent uptime checks

The existing owner-only System Health tab now groups severity, domain, hourly
hits, safe cause and suggested investigation, integrity checks, and WhatsApp
delivery state. It never exposes recipient, message body, database URL, token,
provider error payload, request path, IP, customer name or stack trace. The
owner gate is server-side. Ordinary conflicts, invalid input, expected
redirects and unsuccessful authentication are not infrastructure errors.

No database migration, new provider or new paid service is needed. Existing
StudioIncident hourly groups and 30-day best-effort retention are reused.
The recent table is explicitly limited to 100 groups; totals count actual
hits across the full hour-aligned period. UI reads only aggregate status for
delivery; configuration checks do not prove delivery or storage availability.
Errors captured by Next.js edge runtime or during a database outage remain in
platform logs when persistence cannot work. Pure client-side crashes and
unobserved caught failures are not guaranteed to appear in the incident table.
A completely unavailable site cannot display its own dashboard.

A separate GitHub Actions uptime workflow is prepared for the existing
public repository. Once the owner approves a reviewed release to the default
branch, it checks the public homepage and public database health endpoint
twice per hour, retries a failing check once, and marks a failed run. No
secrets or write requests, no real bookings, no email or WhatsApp messages.
GitHub scheduling is best-effort; workflow failure notifications depend on
the account's notification settings. Scheduled runs are not active on the
review/staging branch; verify the first run after release and confirm who
receives alerts. No paid external monitoring, automated repair or alert
recipient has been enabled. Normal Vercel/Neon probe usage still applies.

Staging verification: build identity check, incident persistence and
aggregation in a rolled-back isolated transaction, application tests,
compile/type check, HTTP read-only smoke tests and owner visual acceptance.
The production branch and deployment are not changed by this phase.
