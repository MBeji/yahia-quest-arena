// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  DEFAULT_WINDOW_HOURS,
  HORLOGE_JUSTE_S,
  MESSAGES_FRESH_TOKEN,
  SEUILS,
  assertProdClientErrorSource,
  buildClientErrorReport,
  ecartHorloge,
  empreinteAppareil,
  readWindowHours,
} from "../export-client-errors.mjs";
import { AUTH_REFUSALS } from "../../../src/shared/integrations/supabase/auth-refusals.ts";
import {
  CLIENT_ERROR_STAGES,
  UNRECOVERED_SUBMISSION_STAGES,
} from "../../../src/shared/lib/client-error-stages.ts";

const meta = {
  windowHours: 8,
  since: "2026-09-03T00:00:00.000Z",
  generatedAt: "2026-09-03T08:00:00.000Z",
};
const ligne = (over = {}) => ({
  id: 1,
  created_at: "2026-09-03T04:00:00.000Z",
  stage: "token-attach",
  err_message: AUTH_REFUSALS.NO_HEADER.message,
  http_status: null,
  ttl_s: 120,
  last_hidden_ms: 0,
  ...over,
});

describe("export-client-errors — la boîte noire agrégée (#938)", () => {
  it("ne dit RIEN sur une fenêtre calme — le silence est l'état normal", () => {
    // Une session qui expire est routinier. C'est la rafale qui est un incident :
    // une garde qui crie sur trois refus est une garde qu'on cesse de lire.
    const doc = buildClientErrorReport([ligne(), ligne(), ligne()], meta);
    expect(doc.total).toBe(3);
    expect(doc.alertes).toEqual([]);
  });

  it("alerte sur la RAFALE, au seuil exact", () => {
    // Message SANS reprise, pour isoler l'alerte de rafale : un refus
    // `fresh-token` répété en déclencherait une seconde, et le test ne dirait
    // plus lequel des deux seuils il mesure.
    const rafale = Array.from({ length: SEUILS.totalParFenetre }, () =>
      ligne({ err_message: AUTH_REFUSALS.MISCONFIGURED.message }),
    );
    expect(buildClientErrorReport(rafale, meta).alertes).toHaveLength(1);
    expect(buildClientErrorReport(rafale.slice(1), meta).alertes).toEqual([]);
  });

  it("les DEUX alertes se lèvent quand une rafale est faite de refus `fresh-token`", () => {
    // Cas réel de #931 : une rafale de `NO_HEADER`, que la table déclare
    // guérissable. Les deux lectures sont vraies et méritent d'être dites.
    const rafale = Array.from({ length: SEUILS.totalParFenetre }, () => ligne());
    expect(buildClientErrorReport(rafale, meta).alertes).toHaveLength(2);
  });

  it("compte à part un refus `fresh-token` qui se répète MALGRÉ la reprise", () => {
    // Le signal le plus intéressant de tous : `auth-refusals.ts` déclare que ce
    // refus se guérit d'un jeton neuf. S'il revient, c'est le CONTRAT qui est
    // faux, pas la session de l'élève — la forme exacte de #931 et #914.
    const rows = Array.from({ length: SEUILS.freshTokenParFenetre }, () =>
      ligne({ err_message: AUTH_REFUSALS.INVALID_TOKEN.message }),
    );
    const doc = buildClientErrorReport(rows, meta);
    expect(doc.freshTokenQuiSeRepete).toBe(SEUILS.freshTokenParFenetre);
    expect(doc.alertes.join(" ")).toMatch(/fresh-token/);
    // Il alerte AVANT le seuil de rafale : le seuil est plus bas, à dessein.
    expect(SEUILS.freshTokenParFenetre).toBeLessThan(SEUILS.totalParFenetre);
  });

  it("ne compte PAS comme `fresh-token` un refus que la table déclare sans reprise", () => {
    const rows = Array.from({ length: SEUILS.freshTokenParFenetre }, () =>
      ligne({ err_message: AUTH_REFUSALS.MISCONFIGURED.message }),
    );
    const doc = buildClientErrorReport(rows, meta);
    expect(doc.freshTokenQuiSeRepete).toBe(0);
    expect(doc.alertes.join(" ")).not.toMatch(/fresh-token/);
  });

  it("lit ses messages DANS `auth-refusals.ts`, jamais en dur", () => {
    // Le message n'existe qu'une fois (c'est tout l'objet de #933). Si un refus
    // change de conduite là-bas, cette garde suit sans qu'on y touche.
    const attendus = Object.values(AUTH_REFUSALS)
      .filter((r) => r.recovery === "fresh-token")
      .map((r) => r.message);
    expect(MESSAGES_FRESH_TOKEN).toEqual(attendus);
    expect(MESSAGES_FRESH_TOKEN.length).toBeGreaterThan(0);
  });

  it("ventile par `stage` et par message, du plus fréquent au moins", () => {
    const doc = buildClientErrorReport(
      [
        ligne({ stage: "outbox-flush" }),
        ligne({ stage: "outbox-flush" }),
        ligne({ stage: "token-attach" }),
      ],
      meta,
    );
    expect(Object.keys(doc.parStage)).toEqual(["outbox-flush", "token-attach"]);
    expect(doc.parStage["outbox-flush"]).toBe(2);
  });

  it("départage les hypothèses d'horloge — un jeton VALIDE refusé n'est pas une expiration", () => {
    const doc = buildClientErrorReport(
      [
        ligne({ ttl_s: 300 }), // valide et pourtant refusé → #914
        ligne({ ttl_s: -5 }), // l'appareil se savait expiré
        ligne({ ttl_s: 10, last_hidden_ms: 120_000 }), // retour de veille
      ],
      meta,
    );
    expect(doc.horloge).toEqual({
      jetonValideRefuse: 1,
      jetonExpire: 1,
      retourDeVeille: 1,
      sansSession: 0,
      refusHorlogeJuste: 0,
    });
  });

  it("une ligne SANS session n'est pas une expiration — `Number(null)` vaut 0, et ça mentait", () => {
    // Le défaut exact qui a fait lire l'issue #1070 de travers : `ttl_s` nul
    // passait `Number.isFinite` à 0, donc tombait dans `<= 0`, donc sous
    // « jeton que l'appareil se savait expiré ». Un visiteur anonyme n'a jamais
    // eu de jeton : il ne mesure aucune horloge, il se compte à part.
    const doc = buildClientErrorReport(
      [ligne({ ttl_s: null }), ligne({ ttl_s: null }), ligne({ ttl_s: -5 })],
      meta,
    );

    expect(doc.horloge.sansSession).toBe(2);
    expect(doc.horloge.jetonExpire).toBe(1);
    expect(doc.horloge.jetonValideRefuse).toBe(0);
  });

  it("une correction ANONYME ne compte pas comme du travail d'élève perdu", () => {
    // `public-submit` : ni session, ni tentative, ni XP — le visiteur revalide
    // et rien n'a été perdu. Au seuil de 3, ces lignes ne doivent RIEN lever,
    // sans quoi l'alarme la plus basse du dépôt se déclenche sur du vent.
    const doc = buildClientErrorReport(
      Array.from({ length: SEUILS.soumissionParFenetre + 2 }, () =>
        ligne({ stage: "public-submit", err_message: "Impossible de corriger le quiz." }),
      ),
      meta,
    );

    expect(doc.soumissionsPerdues).toBe(0);
    expect(doc.alertes).toEqual([]);
    // Elle reste VISIBLE — on ne la compte pas, on ne la cache pas.
    expect(doc.parStage["public-submit"]).toBe(SEUILS.soumissionParFenetre + 2);
    expect(doc.legendeStages["public-submit"]).toBe(CLIENT_ERROR_STAGES["public-submit"].what);
  });

  it("refuse de lire autre chose que la production", () => {
    // Un rapport bien formé de la MAUVAISE base rend la garde aveugle sans que
    // rien ne le dise — le mode de panne qui a coûté 10 jours au triage.
    expect(() => assertProdClientErrorSource("https://un-projet-test.supabase.co")).toThrow(
      /production/,
    );
  });

  it("`--window-hours` : un défaut, ou une erreur — jamais un silence", () => {
    expect(readWindowHours(["node", "x"])).toBe(DEFAULT_WINDOW_HOURS);
    expect(readWindowHours(["node", "x", "--window-hours", "8"])).toBe(8);
    expect(() => readWindowHours(["node", "x", "--window-hours", "huit"])).toThrow();
    expect(() => readWindowHours(["node", "x", "--window-hours", "0"])).toThrow();
  });
});

// =============================================================================
// LE SEUIL QUI MANQUAIT — #938, seconde moitié (2026-09-04).
//
// Le 2026-09-03, une soirée d'exercices d'un élève n'a produit aucune tentative
// en base. La garde a dit « 0 refus dans la fenêtre » et disait vrai : rien
// n'écrivait ces lignes, et les deux seuils d'alors comptaient des sessions
// refusées, pas du travail d'élève.
// =============================================================================
describe("soumissions perdues", () => {
  it("crie sur TROIS soumissions perdues, très loin sous le seuil de rafale", () => {
    const doc = buildClientErrorReport(
      [
        ligne({ stage: "quest-submit", err_message: "Impossible d'enregistrer votre tentative." }),
        ligne({ stage: "quest-submit", err_message: "Impossible d'enregistrer votre tentative." }),
        ligne({ stage: "outbox-send", err_message: "Réponse invalide pour ce type de question." }),
      ],
      meta,
    );

    expect(doc.soumissionsPerdues).toBe(3);
    // 3 lignes : huit fois moins que `totalParFenetre`. C'est tout l'objet du
    // seuil séparé — une soirée de travail effacée n'a pas à ressembler à une
    // rafale pour être vue.
    expect(doc.total).toBeLessThan(SEUILS.totalParFenetre);
    expect(doc.alertes.join(" ")).toMatch(/soumissions de mission n'ont PAS abouti/);
  });

  it("ne compte PAS ce qui se reprend en ligne — `outbox-flush` n'est pas du travail perdu", () => {
    // Deux lignes plus bas, ce chemin force un jeton neuf et rejoue. Une
    // expiration ordinaire y produit une ligne et se répare seule : la compter
    // ferait crier la garde sur une journée normale, et on cesserait de la lire.
    const doc = buildClientErrorReport(
      [
        ligne({ stage: "outbox-flush" }),
        ligne({ stage: "outbox-flush" }),
        ligne({ stage: "outbox-flush" }),
      ],
      meta,
    );

    expect(doc.soumissionsPerdues).toBe(0);
    expect(doc.alertes).toEqual([]);
  });

  it("ne compte pas non plus un refus d'auth pur — ce sont les deux autres seuils qui le tiennent", () => {
    const doc = buildClientErrorReport([ligne(), ligne(), ligne(), ligne()], meta);

    expect(doc.soumissionsPerdues).toBe(0);
    expect(doc.alertes).toEqual([]);
  });

  it("classe DEPUIS la table partagée, jamais depuis une liste retapée ici", () => {
    // Le stage est écrit par trois modules et lu par celui-ci : quatre copies
    // d'une chaîne, c'est la divergence que `auth-refusals.ts` a déjà payée deux
    // fois. Si un stage change de nature là-bas, ce test suit sans qu'on y touche.
    const attendus = Object.keys(CLIENT_ERROR_STAGES).filter(
      (stage) =>
        CLIENT_ERROR_STAGES[stage].concern === "submission" &&
        !CLIENT_ERROR_STAGES[stage].recoversInline,
    );
    expect([...UNRECOVERED_SUBMISSION_STAGES]).toEqual(attendus);
    expect(UNRECOVERED_SUBMISSION_STAGES).toContain("quest-submit");
    expect(UNRECOVERED_SUBMISSION_STAGES).not.toContain("token-attach");
    // Le registre public a son propre stage DEPUIS le 2026-09-20, précisément
    // pour sortir d'ici : les deux registres partageaient `quest-submit`.
    expect(UNRECOVERED_SUBMISSION_STAGES).not.toContain("public-submit");
  });

  it("rend la légende des stages PRÉSENTS, pour que l'issue se lise sans le code", () => {
    const doc = buildClientErrorReport([ligne({ stage: "quest-submit" })], meta);

    expect(doc.legendeStages).toEqual({
      "quest-submit": CLIENT_ERROR_STAGES["quest-submit"].what,
    });
  });

  it("ignore un stage inconnu au lieu de tomber — une ligne périmée n'arrête pas la garde", () => {
    // Un onglet resté ouvert sur un ancien bundle peut encore poster un stage
    // que cette version ne connaît plus.
    const doc = buildClientErrorReport([ligne({ stage: "stage-d-avant" })], meta);

    expect(doc.soumissionsPerdues).toBe(0);
    expect(doc.legendeStages).toEqual({});
    expect(doc.parStage["stage-d-avant"]).toBe(1);
  });
});

describe("R1b — ce qu'une fenêtre de 8 h ne voyait pas", () => {
  const sansReprise = AUTH_REFUSALS.MISCONFIGURED.message;
  const aLHeure = (over = {}) =>
    ligne({ err_message: sansReprise, payload: { clock_skew_s: 5 }, ...over });

  it("crie sur TROIS refus `token-attach` à horloge juste, très loin sous la rafale", () => {
    const rows = Array.from({ length: SEUILS.refusHorlogeJusteParFenetre }, () => aLHeure());
    const doc = buildClientErrorReport(rows, meta);
    expect(doc.horloge.refusHorlogeJuste).toBe(SEUILS.refusHorlogeJusteParFenetre);
    expect(doc.alertes).toHaveLength(1);
    expect(doc.alertes[0]).toMatch(/À L'HEURE/);
    expect(buildClientErrorReport(rows.slice(1), meta).alertes).toEqual([]);
  });

  it("un appareil EN RETARD (le cas mesuré : 3 446 s) n'est pas un refus à horloge juste", () => {
    const rows = Array.from({ length: 5 }, () => aLHeure({ payload: { clock_skew_s: "3446" } }));
    expect(buildClientErrorReport(rows, meta).horloge.refusHorlogeJuste).toBe(0);
    expect(ecartHorloge(rows[0])).toBe(3446);
  });

  it("une ligne d'avant #1402 (sans mesure) ne se range pas « à l'heure »", () => {
    expect(ecartHorloge(ligne())).toBeNull();
    expect(ecartHorloge(ligne({ payload: { clock_skew_s: null } }))).toBeNull();
    expect(ecartHorloge(ligne({ payload: [] }))).toBeNull();
    const rows = Array.from({ length: 5 }, () => ligne({ err_message: sansReprise }));
    expect(buildClientErrorReport(rows, meta).horloge.refusHorlogeJuste).toBe(0);
  });

  it(`la borne est |écart| ≤ ${HORLOGE_JUSTE_S} s, dans les deux sens`, () => {
    const rows = [
      aLHeure({ payload: { clock_skew_s: HORLOGE_JUSTE_S } }),
      aLHeure({ payload: { clock_skew_s: -HORLOGE_JUSTE_S } }),
      aLHeure({ payload: { clock_skew_s: HORLOGE_JUSTE_S + 1 } }),
    ];
    expect(buildClientErrorReport(rows, meta).horloge.refusHorlogeJuste).toBe(2);
  });

  it("n'écrit JAMAIS l'user-agent en clair — l'issue vit dans un dépôt public", () => {
    const ua = "Mozilla/5.0 (Linux; Android 14; SM-A146B)";
    const doc = buildClientErrorReport([ligne({ user_agent: ua })], meta);
    expect(JSON.stringify(doc)).not.toContain("Android");
    expect(Object.keys(doc.parAppareil)).toEqual([empreinteAppareil({ user_agent: ua })]);
    expect(empreinteAppareil({ user_agent: ua })).toMatch(/^[0-9a-f]{8}$/);
    expect(empreinteAppareil({})).toBe("(inconnu)");
  });

  it("relève le refus CHRONIQUE d'un appareil sur trois jours distincts en sept", () => {
    const ua = "appareil-chronique";
    const semaine = ["2026-11-30", "2026-12-01", "2026-12-03"].map((d) =>
      ligne({ created_at: `${d}T20:15:00.000Z`, user_agent: ua }),
    );
    const doc = buildClientErrorReport(
      [],
      { ...meta, generatedAt: "2026-12-05T23:00:00.000Z" },
      semaine,
    );
    expect(doc.chronique.appareils).toEqual([
      { appareil: empreinteAppareil({ user_agent: ua }), jours: 3 },
    ]);
    expect(doc.alertes).toHaveLength(1);
    expect(doc.alertes[0]).toMatch(/CHRONIQUE/);
    // Deux jours seulement, ou le même jour répété : pas chronique.
    const deux = buildClientErrorReport([], meta, [...semaine.slice(0, 2), semaine[0], semaine[0]]);
    expect(deux.alertes).toEqual([]);
  });

  it("une erreur de SOUMISSION répétée n'est pas un refus d'auth chronique", () => {
    const semaine = ["2026-11-30", "2026-12-01", "2026-12-03"].map((d) =>
      ligne({
        created_at: `${d}T20:15:00.000Z`,
        user_agent: "x",
        stage: UNRECOVERED_SUBMISSION_STAGES[0],
        err_message: "network",
      }),
    );
    expect(buildClientErrorReport([], meta, semaine).chronique.appareils).toEqual([]);
  });

  it("alerte quand le plafond MINUTE a été touché — les comptes deviennent des planchers", () => {
    const rows = Array.from({ length: SEUILS.plafondMinute }, () =>
      ligne({ err_message: sansReprise, created_at: "2026-09-03T04:00:12.000Z" }),
    );
    const doc = buildClientErrorReport(rows, meta);
    expect(doc.picMinute).toBe(SEUILS.plafondMinute);
    expect(doc.alertes.some((a) => a.includes("Plafond d'écriture atteint"))).toBe(true);
    expect(buildClientErrorReport(rows.slice(1), meta).picMinute).toBe(SEUILS.plafondMinute - 1);
  });

  it("alerte AVANT que le plafond JOUR ne coupe la garde, puis quand il l'a coupée", () => {
    const gen = { ...meta, generatedAt: "2026-09-03T08:00:00.000Z" };
    const n = (k) =>
      Array.from({ length: k }, () => ({ created_at: "2026-09-03T07:00:00.000Z", stage: "x" }));
    const seuil = SEUILS.plafondJour * SEUILS.alerteJourRatio;
    expect(buildClientErrorReport([], gen, n(seuil - 1)).alertes).toEqual([]);
    expect(buildClientErrorReport([], gen, n(seuil)).alertes[0]).toMatch(/bientôt/);
    expect(buildClientErrorReport([], gen, n(SEUILS.plafondJour)).alertes[0]).toMatch(/ATTEINT/);
    // Hors des 24 h : ne compte pas.
    const vieux = Array.from({ length: SEUILS.plafondJour }, () => ({
      created_at: "2026-09-01T07:00:00.000Z",
      stage: "x",
    }));
    expect(buildClientErrorReport([], gen, vieux).chronique.lignes24h).toBe(0);
  });
});
