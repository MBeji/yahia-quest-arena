-- Instantané des sorties des RPC de progression — pour prouver qu'une réécriture de
-- performance ne change AUCUNE réponse (base jetable + scripts/perf/synthetic-corpus.sql).
--
--   psql -v tag=avant -f scripts/perf/rpc-snapshot.sql
--   psql -f supabase/migrations/<la migration>.sql
--   psql -v tag=apres -f scripts/perf/rpc-snapshot.sql
--   psql -c "SELECT * FROM perf_snap.diff('avant', 'apres')"   -- 0 ligne = équivalent
--
-- Périmètre : pour chaque élève, chaque matière où il a une tentative plus deux qu'il n'a
-- jamais ouvertes (le cas « non touché » est celui que les gardes court-circuitent), et les
-- lectures de rapport sur tout le catalogue. Les tableaux JSON produits sans ORDER BY
-- (`missions` de get_subject_progress) sont triés avant comparaison : leur ordre n'a
-- jamais été garanti.

CREATE SCHEMA IF NOT EXISTS perf_snap;
CREATE TABLE IF NOT EXISTS perf_snap.out (tag text, fn text, k text, v jsonb);
DELETE FROM perf_snap.out WHERE tag = :'tag';

CREATE OR REPLACE FUNCTION perf_snap.sorted(j jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN j ? 'missions'
    THEN jsonb_set(j, '{missions}', COALESCE((SELECT jsonb_agg(m ORDER BY m::text)
                                                FROM jsonb_array_elements(j -> 'missions') m), '[]'))
    ELSE j END;
$$;

CREATE OR REPLACE FUNCTION perf_snap.diff(a text, b text)
RETURNS TABLE (fn text, k text, side text) LANGUAGE sql AS $$
  (SELECT fn, k, 'only-' || a FROM perf_snap.out WHERE tag = a
   EXCEPT SELECT fn, k, 'only-' || a FROM perf_snap.out WHERE tag = b)
  UNION ALL
  (SELECT o1.fn, o1.k, 'differs' FROM perf_snap.out o1
     JOIN perf_snap.out o2 ON o2.tag = b AND o2.fn = o1.fn AND o2.k = o1.k
    WHERE o1.tag = a AND o1.v IS DISTINCT FROM o2.v)
  UNION ALL
  (SELECT fn, k, 'only-' || b FROM perf_snap.out WHERE tag = b
   EXCEPT SELECT fn, k, 'only-' || b FROM perf_snap.out WHERE tag = a);
$$;

CREATE TEMP TABLE snap_pairs AS
SELECT DISTINCT a.user_id, a.subject_id FROM public.attempts a
UNION
SELECT p.id, s.id
  FROM public.profiles p
  CROSS JOIN LATERAL (SELECT id FROM public.subjects
                       WHERE id NOT IN (SELECT subject_id FROM public.attempts WHERE user_id = p.id)
                       ORDER BY md5(id || p.id::text) LIMIT 2) s
 WHERE p.role = 'student';

SELECT set_config('perf_snap.tag', :'tag', false);

DO $$
DECLARE r record; v jsonb; tag text := current_setting('perf_snap.tag');
BEGIN
  FOR r IN SELECT * FROM snap_pairs ORDER BY 1, 2 LOOP
    PERFORM set_config('request.jwt.claim.sub', r.user_id::text, true);
    INSERT INTO perf_snap.out VALUES
      (tag, 'get_subject_progress', r.user_id || '/' || r.subject_id,
       perf_snap.sorted(public.get_subject_progress(r.subject_id))),
      (tag, 'get_recall_availability', r.user_id || '/' || r.subject_id,
       (SELECT jsonb_agg(to_jsonb(x) ORDER BY x.exercise_id)
          FROM public.get_recall_availability(r.subject_id) x)),
      (tag, 'student_subject_stars', r.user_id || '/' || r.subject_id,
       (SELECT jsonb_agg(to_jsonb(x)) FROM public.student_subject_stars(r.user_id, ARRAY[r.subject_id]) x));
  END LOOP;

  FOR r IN SELECT id AS user_id FROM public.profiles WHERE role = 'student' ORDER BY 1 LOOP
    INSERT INTO perf_snap.out VALUES
      (tag, 'student_subject_stars(all)', r.user_id::text,
       (SELECT jsonb_agg(to_jsonb(x) ORDER BY x.subject_id) FROM public.student_subject_stars(r.user_id, NULL) x)),
      (tag, 'student_chapter_gaps(all)', r.user_id::text,
       (SELECT jsonb_agg(to_jsonb(x)) FROM public.student_chapter_gaps(r.user_id, NULL, 3) x)),
      (tag, '_student_report_json', r.user_id::text, public._student_report_json(r.user_id)),
      (tag, '_daily_report_with_scopes', r.user_id::text,
       public._daily_report_with_scopes(r.user_id, current_date - 6, current_date, NULL));
  END LOOP;
END $$;

SELECT :'tag' AS tag, fn, count(*) FROM perf_snap.out WHERE tag = :'tag' GROUP BY fn ORDER BY fn;
