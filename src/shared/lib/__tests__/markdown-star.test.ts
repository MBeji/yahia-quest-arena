import { describe, expect, it } from "vitest";
import { renderLesson } from "@/shared/lib/markdown";

const html = (md: string) => renderLesson(md).html;

// L'étoile d'une notation ou d'une multiplication n'ouvre pas d'italique : deux étoiles sur une
// ligne disparaissaient, et « croissante sur ℝ* » se lisait « croissante sur ℝ ».
describe("l'astérisque : italique ou notation", () => {
  it.each([
    "Sur ℝ*, f′ > 0 : f n'est pas croissante sur ℝ* pour autant",
    "f réalise une bijection de ℝ*₊ sur ℝ*₊, et de ℝ₊* sur ℝ₊*",
    "Si N* = 12, une livraison par mois ; si N* = 1, une seule",
    "il existe t* où v(t*) = v_moy(t₁ ; t₂)",
    "B4 = 2*A4 et D4 = D3 + B3*0,5",
    "Carre (x) rend x * x et Cube (x) rend x * Carre (x)",
  ])("garde les étoiles de « %s »", (line) => {
    const text = html(line).replace(/<[^>]+>/g, "");
    expect(html(line)).not.toContain("<em>");
    expect(text.match(/\*/g)).toHaveLength(line.match(/\*/g)?.length ?? 0);
  });

  it("rend toujours l'italique, même collé à une particule arabe ou près d'une étoile", () => {
    expect(html("l'*amour* et (*ceci*)")).toContain("l'<em>amour</em> et (<em>ceci</em>)");
    expect(html("و*باعَ* أصله، فـ*أَكْرَمَ* مزيد")).toContain("و<em>باعَ</em> أصله، فـ<em>أَكْرَمَ</em>");
    expect(html("Sur ℝ*, *toute* fonction")).toContain("Sur ℝ*, <em>toute</em> fonction");
  });

  it("garde l'étoile d'un titre au sommaire", () => {
    expect(renderLesson("## Étude sur ℝ* et ℕ*").sections[0]?.title).toBe("Étude sur ℝ* et ℕ*");
  });
});
