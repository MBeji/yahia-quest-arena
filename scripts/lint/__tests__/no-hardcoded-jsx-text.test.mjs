// @vitest-environment node
import { RuleTester } from "eslint";
import { afterAll, describe, it } from "vitest";
import tseslint from "typescript-eslint";

import { noHardcodedJsxText } from "../eslint-rules/no-hardcoded-jsx-text.mjs";

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 2022,
    sourceType: "module",
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const FILE = "D:/repo/src/features/quest/components/card.tsx";

ruleTester.run("no-hardcoded-jsx-text", noHardcodedJsxText, {
  valid: [
    { name: "texte du catalogue", filename: FILE, code: `const a = <p>{t.quest.title}</p>;` },
    { name: "la marque", filename: FILE, code: `const a = <b>Na9ra Nal3ab</b>;` },
    {
      name: "la marque en deux span",
      filename: FILE,
      code: `const a = <h1><span>Na9ra</span> <span>Nal3ab</span></h1>;`,
    },
    { name: "la marque arabe", filename: FILE, code: `const a = <b>نقرا نلعب</b>;` },
    { name: "XP et un nombre", filename: FILE, code: `const a = <span>+{xp} XP</span>;` },
    { name: "symboles seuls", filename: FILE, code: `const a = <span>· — × 🪙 / 20</span>;` },
    { name: "une lettre seule", filename: FILE, code: `const a = <span>x</span>;` },
    {
      name: "attribut du catalogue",
      filename: FILE,
      code: `const a = <button aria-label={t.common.close} />;`,
    },
    {
      name: "URL d'exemple technique",
      filename: FILE,
      code: `const a = <input placeholder="https://api.example.com/v1" />;`,
    },
    {
      name: "attribut non lu par l'élève",
      filename: FILE,
      code: `const a = <div data-testid="carte-mission" className="flex" />;`,
    },
  ],
  invalid: [
    {
      name: "texte français en dur",
      filename: FILE,
      code: `const a = <p>Mission suivante</p>;`,
      errors: [{ messageId: "text" }],
    },
    {
      name: "texte arabe en dur",
      filename: FILE,
      code: `const a = <p>المهمّة التالية</p>;`,
      errors: [{ messageId: "text" }],
    },
    {
      name: "aria-label en dur",
      filename: FILE,
      code: `const a = <button aria-label="Fermer" />;`,
      errors: [{ messageId: "attribute" }],
    },
    {
      name: "placeholder en dur dans une expression",
      filename: FILE,
      code: "const a = <input placeholder={`Ta réponse`} />;",
      errors: [{ messageId: "attribute" }],
    },
    {
      name: "alt et title en dur",
      filename: FILE,
      code: `const a = <img alt="Avatar" title="Profil" />;`,
      errors: [{ messageId: "attribute" }, { messageId: "attribute" }],
    },
    {
      name: "« XP » ne couvre pas une phrase",
      filename: FILE,
      code: `const a = <span>Gagne des XP</span>;`,
      errors: [{ messageId: "text" }],
    },
  ],
});
