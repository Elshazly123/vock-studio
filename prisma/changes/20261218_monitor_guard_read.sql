-- Read only the columns required by the booking integrity check. Never grant guard writes.
GRANT SELECT ("bookingId", slot) ON public."BookingCapacityGuard" TO vock_staging_runtime;
-- Before production release apply the same two-column grant to vock_production_runtime.
