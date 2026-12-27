import { describe, expect, it } from "vitest";

import { renderLesson } from "@/shared/lib/markdown";

const classOf = (math: string) =>
  /class="([^"]*lesson-math[^"]*)"/.exec(renderLesson(math, { lang: "ar" }).html)?.[1];

describe("sens d'un bloc $$ … $$", () => {
  it.each([
    "$$ إذا كان a = b فإنّ a + k = b + k $$",
    "$$1 د = 1000 مِلِّيمٍ$$",
    // Une balise ou une entité (`&lt;`) porte des lettres qui n'en sont pas pour le lecteur.
    "$$ **المساحة** = a × b $$",
    "$$ 3 < س $$",
  ])("se lit de droite à gauche quand la première lettre est arabe : %s", (math) => {
    expect(classOf(math)).toBe("lesson-math lesson-math--rtl");
  });

  it.each([
    "$$ cos(x) = الضلع المجاور/الوتر $$",
    "$$ AB < AC وَ AC < AB $$",
    "$$ **AB** = الوتر $$",
    "$$ 3 + 4 = 7 $$",
  ])("reste de gauche à droite sinon : %s", (math) => {
    expect(classOf(math)).toBe("lesson-math");
  });
});
