// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const CSS = readFileSync(resolve(ROOT, "src/styles.css"), "utf-8");
const ROOT_ROUTE = readFileSync(resolve(ROOT, "src/routes/__root.tsx"), "utf-8");

/** Les fichiers déclarés par les @font-face, dans l'ordre de la feuille. */
const DECLARED = [...CSS.matchAll(/url\("(\/fonts\/[^"]+)"\)/g)].map((m) => m[1]);

describe("Fontes auto-hébergées (levier 06)", () => {
  it("déclare les trois familles utilisées par le design system", () => {
    for (const family of ["Orbitron", "Space Grotesk", "Noto Kufi Arabic"]) {
      expect(CSS).toContain(`font-family: "${family}"`);
    }
  });

  it("chaque fichier déclaré existe VRAIMENT dans public/ — un 404 de fonte est muet", () => {
    expect(DECLARED.length).toBeGreaterThan(0);
    for (const href of DECLARED) {
      const file = resolve(ROOT, "public", href.replace(/^\//, ""));
      expect(existsSync(file), `${href} déclaré mais absent`).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1000);
    }
  });

  it("porte un unicode-range par face : sans lui, l'arabe se télécharge pour tout le monde", () => {
    const faces = CSS.split("@font-face").slice(1);
    expect(faces.length).toBe(DECLARED.length);
    for (const face of faces) {
      expect(face.slice(0, face.indexOf("}"))).toContain("unicode-range:");
    }
  });

  it("ne précharge QUE les deux faces latines, et en mode CORS", () => {
    const preloaded = [...ROOT_ROUTE.matchAll(/href: "(\/fonts\/[^"]+)"/g)].map((m) => m[1]);
    expect(preloaded).toEqual([
      "/fonts/space-grotesk-latin-var.woff2",
      "/fonts/orbitron-latin-var.woff2",
    ]);
    // Sans `crossOrigin`, le préchargement ne matche pas la requête de la fonte
    // et le fichier part deux fois — un préchargement qui coûte au lieu de servir.
    expect(ROOT_ROUTE).toContain('crossOrigin: "anonymous"');
  });

  // 2026-11-14 — Orbitron écrivait tous les titres : une face de science-fiction, au zéro
  // barré, sans glyphes arabes. Elle ne porte plus que le logotype.
  it("écrit les titres dans la famille du texte ; Orbitron n'écrit que le logotype", () => {
    const token = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(CSS)?.[1] ?? "";
    expect(token("--font-display")).toContain("Space Grotesk");
    expect(token("--font-display")).not.toContain("Orbitron");
    expect(token("--font-brand")).toMatch(/^"Orbitron"/);
  });

  it("pose `font-brand` sur le logotype des deux coquilles et de l'écran d'accès", () => {
    for (const file of [
      "src/components/public/public-header.tsx",
      "src/routes/_authenticated.tsx",
      "src/routes/auth.tsx",
    ]) {
      const source = readFileSync(resolve(ROOT, file), "utf-8");
      const wordmark = /className="([^"]*)"[^>]*>\s*Na9ra/.exec(source)?.[1] ?? "";
      expect(wordmark, `${file} : logotype sans font-brand`).toContain("font-brand");
      expect(wordmark).not.toContain("font-display");
    }
  });

  // 2026-12-02 — l'énoncé des petits lecteurs (1ʳᵉ-4ᵉ de base) : face arrondie Baloo
  // Bhaijaan 2, jamais préchargée (le test du préchargement ci-dessus l'exclut déjà) et
  // posée par UN seul composant — elle n'a pas à déborder sur l'interface.
  it("réserve `font-kids` à l'énoncé des petits lecteurs", () => {
    expect(CSS).toContain('font-family: "Baloo Bhaijaan 2"');
    expect(/--font-kids:\s*"Baloo Bhaijaan 2"/.test(CSS)).toBe(true);
    const prompt = readFileSync(
      resolve(ROOT, "src/features/quest/components/question-prompt.tsx"),
      "utf-8",
    );
    expect(prompt).toContain("font-kids");
  });

  // 2026-12-26 — sur Android, « i⃗ » s'affichait « i□ » : aucune police du téléphone ne porte
  // la lettre ET la flèche, et le navigateur ne mélange pas deux polices dans un même signe.
  // Le rendu réel se prouve dans `smoke:shell` ; ici, le branchement.
  it("porte la flèche des vecteurs dans le texte et les titres, juste après Space Grotesk", () => {
    const face = CSS.split("@font-face").find((f) => f.includes('"Space Grotesk Vecteurs"')) ?? "";
    const range = face.slice(0, face.indexOf("}"));
    expect(range).toContain("U+20D7");
    // Le couple « lettre + flèche » doit tenir ENTIER dans la plage déclarée.
    expect(range).toContain("U+0041-005A");
    expect(range).toContain("U+0061-007A");
    for (const token of ["--font-sans", "--font-display"]) {
      const stack = new RegExp(`${token}:\\s*([^;]+);`).exec(CSS)?.[1] ?? "";
      expect(stack, token).toMatch(/^"Space Grotesk", "Space Grotesk Vecteurs"/);
    }
  });

  it("ne charge plus rien depuis Google : ni feuille, ni preconnect", () => {
    expect(ROOT_ROUTE).not.toContain("fonts.googleapis.com");
    expect(ROOT_ROUTE).not.toContain("fonts.gstatic.com");
  });
});
