# VOCK studio manager — phase 12.2

Owner-only deterministic dashboard on Preview. No external model requests, paid AI services, packages, schema changes, schedules or automated business writes. It reads fresh scoped aggregates on request (15 reports per owner per 15 minutes). Phase 12.1 controls remain the authority for topic permissions and the paid model budget. The overview cannot query or expose a disabled module, and permissions are checked again before response. No customer names, phones, emails, booking IDs, notes or tokens appear in the report.

- Bookings: confirmed, non-archived sessions; today and next 7 Cairo calendar dates, last 7 complete days versus prior 7; pending queue and past-date requests distinguished. No automatic confirmation/cancellation.
- Finance: confirmed session value (not profit or revenue recognition), actual booking and wallet ledger movements by Cairo month-to-date including cancellation refunds, historical confirmed outstanding excluding hours-credit redemptions. Positive balance means a recorded gap, not proof that the client owes money. Do not double-collect wallet sessions.
- Quotes: non-archived valid/expired open, expiry within 72 hours, acceptances this month (not sales or payment).
- CRM/editing: dated follow-ups, confirmed undelivered work, unassigned workload. No individual employee performance rating; attribution is not sufficiently reliable for ranking.
- Marketing: consenting visits linked to confirmed non-archived bookings; sliding 30-day windows, descriptive comparison threshold of 20 visits per period and 5 percentage points, not significance testing or causal analysis.
- Health: hits in incident buckets updated within last 24 hours, no claim that there are no other issues.

Priority ordering: high (logged incident, historical collection review, overdue editing), today (pending verification/deposit, due follow-up/delivery, expiring quote), monitor (stale requests, descriptive trend, missing assignment, limited sample, refunds/expired quote). Links open existing modules for manual review only. Failed or unavailable module is marked unavailable, never represented as zero. The manager is rules-based, not a conversational model or predictive system. Phase 12.3 customer assistant is unchanged.
