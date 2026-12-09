-- Ensure Phase 4 check and trigger functions resolve public schema objects under pg_restore's empty search_path.
ALTER FUNCTION public.scheduling_descriptor(JSONB, TEXT) SET search_path = public, pg_catalog;
ALTER FUNCTION public.scheduling_initial_snapshot(JSONB) SET search_path = public, pg_catalog;
ALTER FUNCTION public.scheduling_match_snapshot(JSONB) SET search_path = public, pg_catalog;
ALTER FUNCTION public.seed_schedule_version_editor() SET search_path = public, pg_catalog;
ALTER FUNCTION public.seed_schedule_change_version_editor() SET search_path = public, pg_catalog;
ALTER FUNCTION public.guard_schedule_draft_item() SET search_path = public, pg_catalog;
ALTER FUNCTION public.guard_schedule_participation_basis() SET search_path = public, pg_catalog;
ALTER FUNCTION public.guard_schedule_change_item() SET search_path = public, pg_catalog;
ALTER FUNCTION public.guard_match_round_consistency() SET search_path = public, pg_catalog;
