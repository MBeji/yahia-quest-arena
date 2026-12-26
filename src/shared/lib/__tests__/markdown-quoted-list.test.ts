import { describe, expect, it } from "vitest";
import { renderLesson } from "@/shared/lib/markdown";

const html = (md: string) => renderLesson(md).html;

// Une liste écrite dans une citation donnait une citation PAR item, avec son tiret en clair.
describe("la liste citée (`> - …`)", () => {
  it("tient dans une seule citation, en vraie liste", () => {
    expect(html("Avant\n\n> - Norme : **a**\n> - Distance : _b_\n\nAprès")).toBe(
      '<p>Avant</p>\n\n<blockquote class="lesson-quote"><ul class="lesson-ul">' +
        '<li class="lesson-li">Norme : <strong>a</strong></li>' +
        '<li class="lesson-li">Distance : <em>b</em></li>' +
        "</ul></blockquote>\n\n<p>Après</p>",
    );
  });

  it("ne touche ni la citation simple, ni la liste d'un encadré typé, ni un tiret de dialogue", () => {
    expect(html("> Une phrase citée")).toBe(
      '<blockquote class="lesson-quote">Une phrase citée</blockquote>',
    );
    const typed = html("Intro\n\n> ⚠️ **Piège**\n> - un\n> - deux");
    expect(typed).toContain("lesson-blk--");
    expect(typed.match(/<ul/g)).toHaveLength(1);
    expect(typed).not.toContain("lesson-quote");
    expect(html("> — Bonjour, dit-elle")).not.toContain("<li");
  });

  it("garde deux listes séparées par du texte cité", () => {
    const out = html("> - un\n> puis\n> - deux");
    expect(out.match(/<blockquote/g)).toHaveLength(3);
    expect(out.match(/<ul/g)).toHaveLength(2);
  });
});
