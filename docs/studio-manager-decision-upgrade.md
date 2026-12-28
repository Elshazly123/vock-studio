# VOCK Studio Manager — decision centre upgrade (isolated staging)

Preserve the existing AI foundation, manager report and Bulbul chat. Owner-only controls, financial/health/marketing modules and conversational model authorization remain owner-only. A delegated manager must hold both team-management and booking permission; delegated reports are the intersection of the owner-enabled modules and booking/CRM/editing (plus quotation if separately authorized). Recheck session, topic scope, and control version after reading. No change to owner-only chat API, approval settings, database schema, model limits, pricing, booking writes or WhatsApp sends.

CRM reports include a count of clients with a confirmed non-archived session in the prior 90 calendar days and no confirmed non-archived session on or after today; review candidates manually and confirm contact consent. No phone numbers or names leave the aggregate query.

Owner-only health includes WhatsApp configuration state, delivery/failure/uncertain counts for real booking confirmations, queue review backlog and estimated monthly reservation usage (including tests). This is not a Meta invoice or a delivery guarantee. No existing provider switch or budget changed. Bulbul's owner intent recognizer maps WhatsApp and rebooking questions to the relevant authorized report scopes.

All business data reads are aggregate-only. No autonomous decisions or new schedules. The existing model gates, reservations and spend policy remain the sole authority; existing preview model usage occurs only when an owner actively asks, subject to its current policy. Production release requires a separate reviewed migration/release of the established AI foundation, not merging a second manager.
