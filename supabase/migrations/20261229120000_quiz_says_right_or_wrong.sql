-- LE QUIZ DE COMPRÉHENSION DIT « JUSTE » OU « FAUX », QUESTION PAR QUESTION.
--
-- CE QUI A ÉTÉ MESURÉ (production, lecture seule, 2026-12-29)
-- ---------------------------------------------------------------------------
-- Depuis le 1er octobre, 12 élèves sur 30 ont quitté leur tout premier exercice sans le
-- finir. Les douze fois, c'était un quiz de compréhension — la porte obligée de chaque
-- chapitre, et le seul écran du produit où répondre ne disait rien avant la dernière
-- question. Quand la durée est connue, ils partent au bout de 25 secondes environ.
-- C'est la fiche D-2 de l'audit « première visite » du 2026-11-12, option B.
--
-- CE QUE CETTE MIGRATION CHANGE
-- ---------------------------------------------------------------------------
-- `reveal_session_answer` accepte aussi le quiz du catalogue `admin`. Elle y fige la
-- réponse comme en mission, puis dit si elle est juste, et RIEN D'AUTRE : ni la bonne
-- réponse, ni l'explication (NULL toutes les deux). Celle qu'il fallait se trouve dans la
-- leçon.
--
-- CE QUI NE CHANGE PAS
-- ---------------------------------------------------------------------------
-- - La clé du quiz ne sort toujours pas de la base : `check_answers` continue de ne rien
--   rendre pour un quiz, et la fin de partie ne montre toujours aucune correction.
-- - Le verdict vient de `score_quiz`, la fonction qui note déjà le quiz public, appelée
--   avec UNE réponse. Rien de neuf n'est donc exposé : un visiteur pouvait déjà lui poser
--   cette question, une réponse à la fois. Sa borne de débit s'applique telle quelle.
-- - La porte du chapitre (`chapter_quiz_cleared`) : 80 % et 4 s par question.
-- - Une réponse jugée est définitive (20260929120000) : recharger la page reprend la même
--   partie, sur les mêmes réponses. C'est ce qui empêche de lire « faux », de recharger et
--   d'essayer la suivante.
-- - Le Rappel : aucun verdict en cours de partie.
--
-- ADDITIVE : un CREATE OR REPLACE à signature inchangée. Un client antérieur n'appelle pas
-- cette fonction pour un quiz ; un client neuf devant l'ancienne base ne reçoit aucune
-- ligne et enchaîne sans verdict, comme avant. L'ordre de déploiement est libre.
--
-- pgTAP : 100_revealed_answer_is_final.test.sql, partie 9.

CREATE OR REPLACE FUNCTION public.reveal_session_answer(
  p_session_id UUID,
  p_question_id UUID,
  p_choice TEXT
)
RETURNS TABLE (
  question_id UUID,
  choice TEXT,
  is_correct BOOLEAN,
  correct_option TEXT,
  explanation TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user    UUID := auth.uid();
  v_session public.exercise_sessions;
  v_mode    TEXT;
  v_locked  TEXT;
  v_answer  JSONB;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_choice IS NULL OR btrim(p_choice) = '' THEN
    RAISE EXCEPTION 'Choice is required';
  END IF;

  -- Le MÊME verrou de ligne que `submit_exercise_attempt` : une correction et la
  -- soumission d'une même partie ne s'entrelacent jamais — la note voit toutes
  -- les corrections montrées avant elle, et aucune ne se glisse après.
  SELECT *
    INTO v_session
    FROM public.exercise_sessions s
   WHERE s.id = p_session_id
     AND s.user_id = v_user
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid quest session.';
  END IF;

  IF v_session.completed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This quest session is already completed.';
  END IF;

  -- Rien n'est montré hors du catalogue `admin`, ni en Rappel (réponse libre, sans retour
  -- immédiat) : rien n'est donc figé, et le lecteur enchaîne sans verdict.
  IF v_session.variant IS DISTINCT FROM 'classic' THEN
    RETURN;
  END IF;

  SELECT e.mode
    INTO v_mode
    FROM public.questions q
    JOIN public.exercises e ON e.id = q.exercise_id
   WHERE q.id = p_question_id
     AND q.exercise_id = v_session.exercise_id
     AND e.source = 'admin';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF public.is_admin() THEN
    -- Le compte de test (rôle admin) rejoue à volonté : rien n'est figé pour lui, la
    -- correction porte sur la réponse envoyée. Même esprit que `v_unrestricted` dans
    -- `start_exercise_session` — le rôle admin est l'outil du test humain, pas un
    -- compte d'usage, et ce verrou est une porte de PROGRESSION.
    v_locked := p_choice;
  ELSE
    -- Figer AVANT de corriger. `ON CONSTRAINT` plutôt qu'une liste de colonnes :
    -- `question_id` et `choice` sont aussi les noms des colonnes rendues (42702).
    INSERT INTO public.exercise_session_reveals (session_id, question_id, user_id, choice)
    VALUES (p_session_id, p_question_id, v_user, p_choice)
    ON CONFLICT ON CONSTRAINT exercise_session_reveals_pkey DO NOTHING;

    SELECT r.choice
      INTO v_locked
      FROM public.exercise_session_reveals r
     WHERE r.session_id = p_session_id
       AND r.question_id = p_question_id;
  END IF;

  v_answer := jsonb_build_array(
    jsonb_build_object('questionId', p_question_id, 'choice', v_locked)
  );

  -- Le quiz : juste ou faux, et rien d'autre. Les deux NULL sont le contrat — la clé et
  -- l'explication d'un quiz ne sortent jamais d'ici.
  IF v_mode = 'quiz' THEN
    RETURN QUERY
      SELECT p_question_id, v_locked, s.correct = 1, NULL::TEXT, NULL::TEXT
        FROM public.score_quiz(v_session.exercise_id, v_answer) AS s;
    RETURN;
  END IF;

  -- Le verdict de la réponse FIGÉE, rendu avec elle : un client qui demandait
  -- autre chose (second onglet, rejeu d'une requête) l'apprend et l'affiche.
  RETURN QUERY
    SELECT c.question_id, v_locked, c.is_correct, c.correct_option, c.explanation
      FROM public.check_answers(v_session.exercise_id, v_answer) AS c;
END;
$$;

COMMENT ON FUNCTION public.reveal_session_answer(UUID, UUID, TEXT) IS
  'Retour immédiat du lecteur connecté : fige la réponse de la question dans la session (première correction gagnante), puis rend le verdict de la réponse figée. Quiz de compréhension : juste ou faux seulement, correct_option et explanation NULL (20261229120000). Aucune ligne hors du catalogue admin ni en Rappel.';

REVOKE ALL ON FUNCTION public.reveal_session_answer(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_session_answer(UUID, UUID, TEXT) TO authenticated;
