-- Use only on the independently verified Neon staging project.
-- Keep this SQL Editor session private and keep the one-time result out of chat and logs.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL TIME ZONE 'UTC';

DO $guard$
BEGIN
  IF current_database() <> 'vock_staging' OR session_user <> 'vock_staging_migrator'
     OR current_user <> 'vock_staging_migrator' THEN
    RAISE EXCEPTION 'Use the staging migration login in vock_staging.';
  END IF;
  PERFORM id FROM public."TeamMember"
    WHERE username = 'admin' AND "isOwner" FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existing staging owner with the admin username was found.';
  END IF;
END
$guard$;

UPDATE public."AccountToken" AS token
SET "usedAt" = statement_timestamp()
FROM public."TeamMember" AS owner
WHERE owner.username = 'admin' AND owner."isOwner"
  AND token."memberId" = owner.id AND token.purpose = 'operator_reset' AND token."usedAt" IS NULL;

WITH generated AS MATERIALIZED (
  SELECT id AS member_id, "sessionVersion" AS version,
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') AS secret,
    statement_timestamp() + interval '10 minutes' AS expiry
  FROM public."TeamMember" WHERE username = 'admin' AND "isOwner"
), issued AS (
  INSERT INTO public."AccountToken" (id, digest, purpose, "memberId", version, "expiresAt")
  SELECT gen_random_uuid()::text, encode(sha256(convert_to(secret, 'UTF8')), 'hex'),
    'operator_reset', member_id, version, expiry FROM generated
  RETURNING "memberId"
), logged AS (
  INSERT INTO public."AccountAudit" (id, event, "memberId")
  SELECT gen_random_uuid()::text, 'password.operator_issued', "memberId" FROM issued
  RETURNING "memberId"
)
SELECT secret AS one_time_token, expiry AS expires_at
FROM generated JOIN logged ON generated.member_id = logged."memberId";

COMMIT;
