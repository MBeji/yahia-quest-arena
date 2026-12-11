/**
 * INP du lecteur d'exercice — choisir une option, valider, passer à la question suivante —
 * sur le bundle de PRODUCTION servi en local, dans un Chromium bridé comme un téléphone.
 *
 * Pourquoi en local et sur la page publique : en production, jouer une partie connectée
 * écrit une session (règle : aucune mesure écrivante en prod). La page `/exercice/<id>` monte
 * le MÊME composant `<ExercisePlayer/>` que la quête connectée (`/quest/<id>`), avec une
 * stratégie anonyme : le travail fait au tap (rendu de la carte, du verdict, de la question
 * suivante) est celui de l'élève connecté ; seuls les appels serveur diffèrent, et un appel
 * réseau n'entre pas dans l'INP (l'INP s'arrête à la première peinture après le geste).
 *
 * Hermétique comme `perf:budget` : `serve-dist.mjs` sert `dist/`, et le faux Supabase
 * ci-dessous répond des données de fixture — six QCM à quatre options aux longueurs de la
 * production (énoncé ≈ 260 caractères, explication ≈ 300, 2026-12-02), en français et en
 * arabe. Aucune requête ne sort de la machine.
 *
 * Mesure : Event Timing (`PerformanceObserver` type `event`, seuil 16 ms — le plus bas que
 * le navigateur rapporte ; une interaction plus courte s'écrit « < 16 »). Par geste, la durée
 * de l'interaction la plus longue ; l'INP d'une partie de 18 gestes est son maximum.
 *
 * Usage :
 *   npm run build   (ou `npm run perf:budget`, qui construit dist/ avec l'env factice)
 *   node perf/runtime/measure-inp.mjs [--cpu 4] [--runs 3] [--locale fr|ar|both]
 * Résultats et lecture : docs/stabilisation-2026-12/performance.md §4.6.
 */

import { launchChromium, PHONE_PROFILE } from "./measure-pages.mjs";
import { ORIGIN, serveDist } from "./serve-dist.mjs";

const args = process.argv.slice(2);
const take = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const CPU = Number(take("--cpu", PHONE_PROFILE.cpuSlowdown));
const RUNS = Number(take("--runs", 3));
const LOCALES = take("--locale", "both") === "both" ? ["fr", "ar"] : [take("--locale")];

// ---------- Fixtures ----------
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const TEXT = {
  fr: {
    prompt:
      "On considère la fonction f définie sur l'ensemble des réels par f(x) = 2x² − 3x + 1. " +
      "Un élève affirme que f admet un minimum atteint en un unique point, et que ce minimum " +
      "est strictement négatif. Parmi les propositions suivantes, laquelle décrit correctement " +
      "la situation ?",
    options: [
      "Le minimum de f vaut −1/8 et il est atteint en x = 3/4.",
      "La fonction f n'admet aucun minimum sur l'ensemble des réels.",
      "Le minimum de f vaut 1 et il est atteint en x = 0.",
      "Le minimum de f vaut −3 et il est atteint en x = −3/4.",
    ],
    explanation:
      "f est un polynôme du second degré de coefficient dominant positif : sa courbe est une " +
      "parabole tournée vers le haut, et son minimum est atteint au sommet, en x = −b/(2a) = 3/4. " +
      "En remplaçant, f(3/4) = 2 × 9/16 − 9/4 + 1 = 9/8 − 18/8 + 8/8 = −1/8. Le minimum est bien " +
      "strictement négatif, et il est atteint en un unique point : l'élève a raison.",
    title: "Mission 3 — Le sommet d'une parabole",
    chapter: "Fonctions du second degré",
    subject: "Mathématiques",
  },
  ar: {
    prompt:
      "نعتبر الدالة f المعرّفة على مجموعة الأعداد الحقيقية بـ f(x) = 2x² − 3x + 1. يؤكّد تلميذ أنّ " +
      "الدالة f تقبل قيمة دنيا تبلغها في نقطة وحيدة، وأنّ هذه القيمة الدنيا سالبة قطعًا. أيّ " +
      "الاقتراحات التالية يصف الوضعية وصفًا صحيحًا؟",
    options: [
      "القيمة الدنيا للدالة f هي −1/8 وتبلغها عند x = 3/4.",
      "الدالة f لا تقبل أيّ قيمة دنيا على مجموعة الأعداد الحقيقية.",
      "القيمة الدنيا للدالة f هي 1 وتبلغها عند x = 0.",
      "القيمة الدنيا للدالة f هي −3 وتبلغها عند x = −3/4.",
    ],
    explanation:
      "الدالة f كثير حدود من الدرجة الثانية معامله الأعلى موجب: منحناها قطع مكافئ مفتوح نحو " +
      "الأعلى، وقيمتها الدنيا تُبلغ عند الرأس، أي عند x = −b/(2a) = 3/4. بالتعويض نجد " +
      "f(3/4) = 2 × 9/16 − 9/4 + 1 = −1/8. القيمة الدنيا إذن سالبة قطعًا وتُبلغ في نقطة وحيدة: " +
      "التلميذ على حقّ.",
    title: "المهمّة 3 — رأس القطع المكافئ",
    chapter: "دوال الدرجة الثانية",
    subject: "الرياضيات",
  },
};
const QUESTIONS = 6;

function fixture(locale, base) {
  const t = TEXT[locale];
  const exerciseId = uuid(base);
  const chapterId = uuid(base + 1);
  const questions = Array.from({ length: QUESTIONS }, (_, i) => ({
    id: uuid(base + 10 + i),
    prompt: `${i + 1}. ${t.prompt}`,
    options: t.options.map((text, k) => ({ id: "abcd"[k], text })),
    display_order: i + 1,
    question_type: "mcq",
  }));
  const exercise = {
    id: exerciseId,
    title: t.title,
    mode: "practice",
    source: "admin",
    xp_reward: 50,
    reward_coins: 0,
    difficulty: 2,
    display_order: 3,
    chapter_id: chapterId,
    subject_id: `perf-${locale}`,
    correction_video: null,
    manuel_ref: null,
    target_student_id: null,
    created_by: null,
    created_at: "2026-12-01T00:00:00+00:00",
    subjects: {
      id: `perf-${locale}`,
      name_fr: t.subject,
      color_token: "primary",
      icon: "book",
      content_language: locale,
      grade_id: null,
      grades: null,
    },
    chapters: { id: chapterId, title: t.chapter, subject_id: `perf-${locale}` },
  };
  return { exerciseId, exercise, questions, explanation: t.explanation };
}

const FIXTURES = { fr: fixture("fr", 100), ar: fixture("ar", 200) };
const byExercise = new Map(Object.values(FIXTURES).map((f) => [f.exerciseId, f]));
const byQuestion = new Map(
  Object.values(FIXTURES).flatMap((f) => f.questions.map((q) => [q.id, f])),
);

/** Le faux PostgREST : juste ce que le lecteur public lit, le reste vide. */
function fakeSupabase(url, init, input) {
  const u = new URL(url);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : {}));
  const wantsObject = (headers.get("accept") ?? "").includes("vnd.pgrst.object");
  const reply = (rows) => Response.json(wantsObject ? (rows[0] ?? null) : rows);
  const eq = (key) => (u.searchParams.get(key) ?? "").replace(/^eq\./, "");
  const path = u.pathname;

  if (path.endsWith("/rest/v1/exercises")) {
    if (eq("mode") === "quiz") return reply([]);
    // La lecture du <head> (getExerciseMeta) : en échec, la page se rend sans en-tête riche
    // et le lecteur charge côté client — le chemin de l'élève, et le seul qu'on mesure.
    if ((u.searchParams.get("select") ?? "").startsWith("title")) {
      return Response.json({ message: "measure-inp: head non servi" }, { status: 500 });
    }
    const f = byExercise.get(eq("id"));
    return reply(f ? [f.exercise] : []);
  }
  if (path.endsWith("/rest/v1/questions")) {
    const f = byExercise.get(eq("exercise_id"));
    if (!f) return reply([]);
    const select = u.searchParams.get("select") ?? "";
    return reply(
      select === "id,question_type"
        ? f.questions.map(({ id, question_type }) => ({ id, question_type }))
        : f.questions,
    );
  }
  if (path.endsWith("/rest/v1/rpc/check_answers")) {
    const body = JSON.parse(String(init?.body ?? "{}"));
    const rows = (body.p_answers ?? []).map((a) => ({
      question_id: a.questionId,
      is_correct: a.choice === "a",
      correct_option: "a",
      explanation: byQuestion.get(a.questionId)?.explanation ?? null,
    }));
    return Response.json(rows);
  }
  return wantsObject ? Response.json(null) : Response.json([]);
}

// ---------- Mesure ----------
async function playOnce(browser, locale) {
  const context = await browser.newContext({
    viewport: PHONE_PROFILE.viewport,
    userAgent: PHONE_PROFILE.userAgent,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: locale === "ar" ? "ar-TN" : "fr-FR",
  });
  if (locale !== "fr") {
    await context.addCookies([{ name: "xp-scholars-locale", value: locale, url: ORIGIN }]);
  }
  const page = await context.newPage();
  await page.route("**/*", (route) =>
    route.request().url().startsWith(ORIGIN) ? route.continue() : route.abort(),
  );
  const cdp = await context.newCDPSession(page);
  await page.addInitScript(() => {
    window.__events = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.interactionId) continue;
        window.__events.push({
          id: e.interactionId,
          name: e.name,
          start: e.startTime,
          duration: e.duration,
          input: e.processingStart - e.startTime,
          processing: e.processingEnd - e.processingStart,
        });
      }
    }).observe({ type: "event", durationThreshold: 16, buffered: true });
  });

  await page.goto(`${ORIGIN}/exercice/${FIXTURES[locale].exerciseId}`, { waitUntil: "load" });
  const radios = page.getByRole("radiogroup").first().getByRole("radio");
  await radios.first().waitFor({ timeout: 30_000 });
  // Le bridage après le chargement : on mesure les gestes, pas l'hydratation (bornée par
  // `perf:budget`, TBT). Le réseau reste celui de la machine : un aller-retour n'est pas de
  // l'INP, et un réseau bridé ne ferait qu'allonger la partie.
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await page.waitForTimeout(500);

  const steps = [];
  const gesture = async (label, act, settle) => {
    const from = await page.evaluate(() => performance.now());
    await act();
    await settle();
    await page.waitForTimeout(400); // les entrées Event Timing arrivent après la peinture
    const worst = await page.evaluate(
      (t0) =>
        window.__events
          .filter((e) => e.start >= t0)
          .reduce((max, e) => (e.duration > (max?.duration ?? -1) ? e : max), null),
      from,
    );
    steps.push({ label, ...(worst ?? { duration: null }) });
  };

  const submit = page.getByTestId("quest-submit");
  const feedback = page.getByTestId("quest-feedback");
  for (let q = 0; q < QUESTIONS; q += 1) {
    const card = page.locator("[data-question-id]").first();
    const before = await card.getAttribute("data-question-id");
    // Une réponse sur trois fausse : le verdict « raté » (explication) se rend aussi.
    const pick = q % 3 === 2 ? 1 : 0;
    await gesture(
      "choisir",
      () => page.getByRole("radiogroup").first().getByRole("radio").nth(pick).click(),
      () => submit.waitFor({ state: "visible" }),
    );
    await gesture(
      "valider",
      () => submit.click(),
      () => feedback.waitFor({ state: "visible", timeout: 15_000 }),
    );
    await gesture(
      q === QUESTIONS - 1 ? "terminer" : "suivante",
      () => submit.click(),
      async () => {
        await page.waitForFunction(
          (prev) => {
            const el = document.querySelector("[data-question-id]");
            return (
              document.querySelector('[data-testid="quest-score"]') !== null ||
              (el && el.getAttribute("data-question-id") !== prev)
            );
          },
          before,
          { timeout: 15_000 },
        );
      },
    );
  }
  await context.close();
  return steps;
}

const fmt = (n) => (n == null ? "< 16" : String(Math.round(n)));

// La correction d'un visiteur passe par le client de service du serveur (`check_answers`
// sous la borne par visiteur) : il exige une clé — factice, comme le reste, elle ne sort pas.
process.env.SUPABASE_SERVICE_ROLE_KEY = "measure-inp-dummy-key";
const server = await serveDist({ supabase: fakeSupabase });
const browser = await launchChromium();
let worstOverall = 0;
try {
  for (const locale of LOCALES) {
    const all = [];
    for (let r = 0; r < RUNS; r += 1) all.push(...(await playOnce(browser, locale)));
    console.log(
      `\n${locale.toUpperCase()} — CPU ÷ ${CPU}, ${RUNS} parties de ${QUESTIONS} questions`,
    );
    console.log("| Geste | n | médiane (ms) | max (ms) | max : attente / traitement (ms) |");
    console.log("| --- | ---: | ---: | ---: | --- |");
    for (const label of ["choisir", "valider", "suivante", "terminer"]) {
      const rows = all.filter((s) => s.label === label);
      if (rows.length === 0) continue;
      const values = rows.map((s) => s.duration ?? 0).sort((a, b) => a - b);
      const worst = rows.reduce((m, s) => ((s.duration ?? 0) > (m.duration ?? 0) ? s : m), rows[0]);
      const median = values[Math.floor(values.length / 2)];
      worstOverall = Math.max(worstOverall, worst.duration ?? 0);
      console.log(
        `| ${label} | ${rows.length} | ${fmt(median || null)} | ${fmt(worst.duration)} | ${
          worst.duration == null
            ? "—"
            : `${fmt(worst.input)} / ${fmt(worst.processing)} (${worst.name})`
        } |`,
      );
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(
  `\nINP (pire interaction mesurée) : ${fmt(worstOverall || null)} ms — critère ≤ 200 ms`,
);
process.exit(0);
