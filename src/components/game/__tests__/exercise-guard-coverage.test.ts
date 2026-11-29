// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * LE FILET DE LA GARDE D'EXERCICE (docs/garde-exercice.md).
 *
 * Un écran qui pose une question passe par `<QuestionInput>`. Chacun doit être servi DANS une
 * zone gardée (copie neutralisée, question masquée hors de la fenêtre) — ou figurer ici comme
 * exempté, avec sa raison. Un nouvel écran de question qui oublie la garde fait échouer ce test :
 * c'est exactement l'oubli qu'il existe pour attraper.
 */
const SRC = join(process.cwd(), "src");

/** Fichier qui rend `<QuestionInput>` → fichier qui pose la zone gardée autour. */
const GUARDED_BY: Record<string, string> = {
  "features/quest/components/exercise-player.tsx": "features/quest/components/exercise-player.tsx",
  "routes/_authenticated/dungeon.tsx": "routes/_authenticated/dungeon.tsx",
  "features/placement/components/placement-runner.tsx":
    "features/placement/components/placement-runner.tsx",
  "features/exam/components/exam-question-card.tsx": "routes/_authenticated/examen.$examId.tsx",
  "features/duel/components/duel-arena.tsx": "routes/_authenticated/duel.$duelId.tsx",
};

/** Rend (ou cite) `<QuestionInput>` sans être un écran de jeu. */
const EXEMPT: Record<string, string> = {
  "components/game/question-input.tsx": "la primitive elle-même",
  "features/quest/components/quest-review-list.tsx":
    "la correction de fin de partie : les réponses y sont déjà données",
};

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__") return [];
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

const key = (file: string) => relative(SRC, file).split(sep).join("/");

describe("garde d'exercice — couverture des écrans de question", () => {
  const withQuestionInput = tsxFiles(SRC)
    .filter((file) => readFileSync(file, "utf8").includes("<QuestionInput"))
    .map(key)
    .sort();

  it("chaque écran qui pose une question est gardé, ou exempté avec sa raison", () => {
    const unknown = withQuestionInput.filter((file) => !(file in GUARDED_BY) && !(file in EXEMPT));
    expect(
      unknown,
      "écran de question sans garde : l'envelopper dans <GuardedQuestionZone> (ou <ExerciseGuardZone>), puis le déclarer ici",
    ).toEqual([]);
  });

  it("la zone gardée est réellement posée là où ce filet le dit", () => {
    for (const [screen, guardFile] of Object.entries(GUARDED_BY)) {
      const source = readFileSync(join(SRC, guardFile), "utf8");
      expect(
        /<(GuardedQuestionZone|ExerciseGuardZone)[\s>]/.test(source),
        `${guardFile} ne pose plus la zone gardée autour de ${screen}`,
      ).toBe(true);
    }
  });

  it("ne garde pas la trace d'un écran disparu", () => {
    for (const file of [...Object.keys(GUARDED_BY), ...Object.keys(EXEMPT)]) {
      expect(withQuestionInput, `${file} ne rend plus <QuestionInput>`).toContain(file);
    }
  });
});
