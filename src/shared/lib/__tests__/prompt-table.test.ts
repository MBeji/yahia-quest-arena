import { describe, expect, it } from "vitest";

import {
  hasCodeBlock,
  isTableSeparator,
  splitPromptBlocks,
  withoutCodeBlocks,
} from "@/shared/lib/prompt-table";

const kinds = (text: string) => splitPromptBlocks(text).map((block) => block.kind);

describe("splitPromptBlocks", () => {
  it("reconnaît un tableau entre deux phrases", () => {
    expect(
      splitPromptBlocks(
        "Intensité de la pesanteur :\n\n| Lune | Terre |\n|---|---|\n| 1,6 | 9,8 |\n\nQuel astre ?",
      ),
    ).toEqual([
      { kind: "line", text: "Intensité de la pesanteur :" },
      { kind: "table", header: ["Lune", "Terre"], rows: [["1,6", "9,8"]] },
      { kind: "line", text: "Quel astre ?" },
    ]);
  });

  it("accepte les espaces en fin de ligne et les cellules vides", () => {
    expect(splitPromptBlocks("| x | y |\n| :--- | ---: |  \n| 1 |  |")).toEqual([
      { kind: "table", header: ["x", "y"], rows: [["1", ""]] },
    ]);
  });

  it("sépare deux tableaux qui se suivent", () => {
    expect(
      splitPromptBlocks("| a | b |\n|---|---|\n| 1 | 2 |\n| c | d |\n|---|---|\n| 3 | 4 |"),
    ).toEqual([
      { kind: "table", header: ["a", "b"], rows: [["1", "2"]] },
      { kind: "table", header: ["c", "d"], rows: [["3", "4"]] },
    ]);
  });

  it.each(["|2π − 6|", "Résoudre :\n|x − 1| = 4", "|a − 5| + |b + 3|\n|a| = |b|", "|x|\n|y|"])(
    "ne prend jamais une valeur absolue pour une cellule : %s",
    (text) => {
      expect(kinds(text)).not.toContain("table");
    },
  );

  it("laisse en lignes un tableau mal formé, que `content:qa` signale", () => {
    const blocks = splitPromptBlocks("| a | b |\n|---|---|---|\n| 1 | 2 |");
    expect(blocks.some((b) => b.kind === "line" && isTableSeparator(b.text))).toBe(true);
  });
});

describe("blocs de code", () => {
  const CODE = "if n == 0:\n    return 1\n\n# fin | x |";
  const RAW = `Que rend-elle ?\n\`\`\`python\n${CODE}\n\`\`\`\npour n = 3`;

  it("garde les retraits et les lignes vides, entre deux phrases", () => {
    expect(splitPromptBlocks(RAW)).toEqual([
      { kind: "line", text: "Que rend-elle ?" },
      { kind: "code", text: CODE },
      { kind: "line", text: "pour n = 3" },
    ]);
    expect(withoutCodeBlocks(RAW)).not.toContain("return");
  });

  it("sépare deux blocs", () => {
    expect(kinds("```\na\n```\nou\n```\nb\n```")).toEqual(["code", "line", "code"]);
  });

  it("laisse en texte un bloc non refermé et du code au milieu d'une phrase", () => {
    for (const raw of ["```python\nx = 1", "la boucle `for`", "voir ```x``` ici"]) {
      expect(hasCodeBlock(raw)).toBe(false);
      expect(kinds(raw)).not.toContain("code");
    }
  });
});
