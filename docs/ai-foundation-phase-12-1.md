# VOCK AI phase 12.1

- Preview only. Production main and production DB are untouched.
- Owner-only manager and settings. Public assistant reads public catalogue and policies. Topic and global switches independently disable requests server-side.
- Zero additional AI spending: database default 0 and runtime role cannot change it. Model also needs explicit server-side opt-in, OIDC and a bounded atomic reservation. Transport tests use mock responses; no external model requests, gateway activation, payment, or subscription.
- No user prompt, identity, cookies, client contact, or payment data goes to the provider. Only approved topic and scoped numeric aggregates; public topics have no facts sent externally. No tools or business writes.
- Review requests and owner decisions are administrative review markers, not automatically generated recommendations and not authorization to execute changes. No booking, payment, CRM, quotation, pricing or WhatsApp mutation.
- Anonymous usage rollups for last 30 days; sampled 500-row cleanup during traffic, not guaranteed calendar deletion in absence of requests. Owner account audit records configuration and review decisions; it remains append-only for the runtime. The UI displays recent AI-specific review events and the latest configuration change only; no conversation contents.
- Apply only the matching versioned additive SQL to the verified environment after rehearsal. No production migration or deployment without separate approval. Further phases 12.2 and 12.3 require follow-up acceptance.
