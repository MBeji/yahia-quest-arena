// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isBacParcours } from "../bac-parcours";
import {
  MIXED_EXAM_GROUP_KEY,
  SEVERAL_SUBJECTS_GROUP_KEY,
  groupExamsBySubject,
  nextExamToSit,
  splitExamsByParcours,
} from "../exam-groups";

/**
 * Le rangement du catalogue. Ce qu'il ne doit jamais faire : réordonner. L'ordre
 * vient du corpus (`displayOrder`), via `list_mock_exams` ; un tri de plus ici
 * serait un second réglage, que personne ne penserait à tenir.
 */

const exam = (id: string, subjectId: string | null, subjectName: string | null = subjectId) => ({
  id,
  parcoursId: "concours-9eme",
  subjectId,
  subjectName,
});

describe("groupExamsBySubject", () => {
  it("ne rend aucun groupe pour une liste vide", () => {
    expect(groupExamsBySubject([])).toEqual([]);
  });

  it("garde un seul groupe sans matière quand il n'y a que des concours blancs", () => {
    const groups = groupExamsBySubject([exam("a", null), exam("b", null)]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: MIXED_EXAM_GROUP_KEY, subjectId: null });
    expect(groups[0]?.exams.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("place les concours blancs multi-matières en tête, où qu'ils soient dans la liste", () => {
    const groups = groupExamsBySubject([
      exam("fr-1", "french", "Français"),
      exam("blanc", null),
      exam("ar-1", "arabic", "العربية"),
    ]);
    expect(groups.map((g) => g.key)).toEqual([MIXED_EXAM_GROUP_KEY, "french", "arabic"]);
  });

  it("range les matières dans l'ordre de leur premier examen, et les examens dans l'ordre reçu", () => {
    const groups = groupExamsBySubject([
      exam("ar-1", "arabic", "العربية"),
      exam("fr-1", "french", "Français"),
      exam("ar-2", "arabic", "العربية"),
      exam("fr-2", "french", "Français"),
    ]);
    expect(groups.map((g) => g.subjectName)).toEqual(["العربية", "Français"]);
    expect(groups[0]?.exams.map((e) => e.id)).toEqual(["ar-1", "ar-2"]);
    expect(groups[1]?.exams.map((e) => e.id)).toEqual(["fr-1", "fr-2"]);
  });

  it("retrouve le nom de la matière sur un examen suivant quand le premier ne le porte pas", () => {
    const groups = groupExamsBySubject([
      exam("fr-1", "french", null),
      exam("fr-2", "french", "Français"),
    ]);
    expect(groups[0]?.subjectName).toBe("Français");
  });

  it("ne modifie pas la liste reçue", () => {
    const input = [exam("fr-1", "french", "Français"), exam("blanc", null)];
    const copy = structuredClone(input);
    groupExamsBySubject(input);
    expect(input).toEqual(copy);
  });
});

describe("examens du bac", () => {
  it("n'appelle pas « concours blanc » une épreuve de bac à deux matières", () => {
    const groups = groupExamsBySubject([
      { ...exam("physique-chimie", null), parcoursId: "concours-bac-math" },
      exam("blanc-9e", null),
    ]);
    expect(groups.map((g) => [g.key, g.exams[0]?.id])).toEqual([
      [MIXED_EXAM_GROUP_KEY, "blanc-9e"],
      [SEVERAL_SUBJECTS_GROUP_KEY, "physique-chimie"],
    ]);
  });

  it("reconnaît une section de bac, et rien d'autre", () => {
    expect(isBacParcours("concours-bac")).toBe(true);
    expect(isBacParcours("concours-bac-sciences-exp")).toBe(true);
    for (const id of ["concours-9eme", "ecole-3eme-sec-math", "", null, undefined]) {
      expect(isBacParcours(id)).toBe(false);
    }
  });
});

describe("splitExamsByParcours", () => {
  const bac = { ...exam("bac", "m"), parcoursId: "concours-bac-math" };
  const neuvieme = exam("9e", "fr");

  it("sépare la classe de l'élève des autres, sans rien perdre", () => {
    const { mine, others } = splitExamsByParcours([neuvieme, bac], "concours-bac-math");
    expect(mine).toEqual([bac]);
    expect(others).toEqual([neuvieme]);
  });

  it("montre tout à qui n'a pas de classe", () => {
    expect(splitExamsByParcours([neuvieme, bac], null)).toEqual({
      mine: [neuvieme, bac],
      others: [],
    });
  });
});

describe("nextExamToSit", () => {
  const sit = (id: string, finishedAt?: string | null) => ({
    id,
    mySessions: finishedAt === undefined ? [] : [{ kind: "ranked" as const, finishedAt }],
  });

  it("propose la copie ouverte avant tout, puis le premier examen jamais passé", () => {
    expect(nextExamToSit([sit("a"), sit("b", null)])?.id).toBe("b");
    expect(nextExamToSit([sit("a", "2026-12-01"), sit("b")])?.id).toBe("b");
    expect(nextExamToSit([sit("a", "2026-12-01")])).toBeNull();
  });

  it("ne prend pas un entraînement pour une copie classée", () => {
    const practised = { id: "a", mySessions: [{ kind: "practice" as const, finishedAt: null }] };
    expect(nextExamToSit([practised])?.id).toBe("a");
  });
});
