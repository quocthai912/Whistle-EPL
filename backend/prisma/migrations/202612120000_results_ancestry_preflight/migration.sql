-- Never manufacture an ancestor for retained content. The following migration installs
-- validated constraints; stop deployment here when the source history needs recovery.
DO $$
DECLARE relation_name text; offending_id uuid;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY['match_report_version','match_progression_correction_version','result_eligibility_review_version'] LOOP
   EXECUTE format('SELECT id FROM %I WHERE predecessor_version_id=id ORDER BY id LIMIT 1',relation_name) INTO offending_id;
   IF offending_id IS NOT NULL THEN
     RAISE EXCEPTION 'Self-predecessor in %: %',relation_name,offending_id
       USING HINT='Preserve the database and restore verified ancestry from a known-good backup before retrying; do not null or replace submitted predecessors.';
   END IF;
 END LOOP;
END; $$;
