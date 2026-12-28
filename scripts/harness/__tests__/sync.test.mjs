// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  buildClaudeSettings,
  buildCorpusSettings,
  buildCorpusViews,
  flattenAllow,
  readSources,
  serialise,
} from "../sync.mjs";

const POLICY = {
  allow: {
    $comment: "ignored — not a rule group",
    gates: ["Bash(npm run verify)", "Bash(npm test)"],
    "git-readonly": ["Bash(git status)"],
  },
  deny: [
    { rule: "Bash(supabase db push:*)", reason: "prod migrates via CI only" },
    { rule: "Bash(supabase db reset:*)", reason: "destructive" },
  ],
};

describe("flattenAllow", () => {
  it("flattens intent groups into a single ordered list", () => {
    expect(flattenAllow(POLICY.allow)).toEqual([
      "Bash(npm run verify)",
      "Bash(npm test)",
      "Bash(git status)",
    ]);
  });

  it("skips $-prefixed keys (comments, not rule groups)", () => {
    expect(flattenAllow({ $comment: "note", a: ["x"] })).toEqual(["x"]);
  });

  it("tolerates a missing or empty allow map", () => {
    expect(flattenAllow(undefined)).toEqual([]);
    expect(flattenAllow({})).toEqual([]);
  });

  it("ignores a group whose value is not an array", () => {
    expect(flattenAllow({ bad: "oops", good: ["x"] })).toEqual(["x"]);
  });
});

describe("buildClaudeSettings", () => {
  const settings = buildClaudeSettings({ policy: POLICY });

  it("reduces deny entries to their rule (the reason stays documentation)", () => {
    expect(settings.permissions.deny).toEqual([
      "Bash(supabase db push:*)",
      "Bash(supabase db reset:*)",
    ]);
  });

  it("compile le mode de démarrage quand la policy le fixe, et n'en invente pas sinon", () => {
    expect(settings.permissions.defaultMode).toBeUndefined();
    const withMode = buildClaudeSettings({
      policy: { ...POLICY, mode: { $comment: "…", default: "acceptEdits" } },
    });
    expect(withMode.permissions.defaultMode).toBe("acceptEdits");
    expect(Object.keys(withMode.permissions)).toEqual(["defaultMode", "allow", "deny"]);
  });

  it("carries a DO NOT EDIT marker so a human opening the file is warned", () => {
    expect(settings.$comment).toMatch(/DO NOT EDIT/);
    expect(settings.$comment).toMatch(/harness:sync/);
  });

  it("wires the deterministic command hooks, including the production guard", () => {
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toContain("guard-generated.mjs");
    const [, prod] = settings.hooks.PreToolUse;
    expect(prod.hooks[0].command).toContain("guard-prod.mjs");
    for (const tool of [
      "Bash",
      "mcp__github__actions_run_trigger",
      "mcp__plugin_github_github__x",
    ]) {
      expect(tool).toMatch(new RegExp(`^(?:${prod.matcher})$`));
    }
    expect(settings.hooks.PostToolUse[0].hooks[0].command).toContain("format-changed.mjs");
  });

  it("amorce la session cloud au démarrage et à la reprise (étude cloud-first, lot 1)", () => {
    const [entry] = settings.hooks.SessionStart;
    expect(entry.matcher).toBe("startup|resume");
    expect(entry.hooks[0]).toMatchObject({ type: "command", timeout: 300 });
    expect(entry.hooks[0].command).toContain("session-start.mjs");
  });

  it("no longer emits an agent hook or a hardcoded model (étude IA→déterministe, L1)", () => {
    const json = serialise(settings);
    expect(json).not.toContain('"type": "agent"');
    expect(json).not.toContain('"model"');
    expect(json).not.toContain('"prompt"');
  });

  it("is deterministic — same sources produce a byte-identical object", () => {
    const again = buildClaudeSettings({ policy: POLICY });
    expect(serialise(again)).toBe(serialise(settings));
  });
});

describe("la vue du corpus — une seule politique pour les deux dépôts", () => {
  const policy = {
    ...POLICY,
    corpus: { $comment: "…", families: ["gates"], allow: ["Bash(gh workflow run x.yml:*)"] },
  };

  it("reprend les familles choisies, ses règles propres et TOUS les dénis", () => {
    const { permissions, hooks } = buildCorpusSettings({ policy });
    expect(permissions).toEqual({
      allow: ["Bash(npm run verify)", "Bash(npm test)", "Bash(gh workflow run x.yml:*)"],
      deny: ["Bash(supabase db push:*)", "Bash(supabase db reset:*)"],
    });
    expect(hooks.PreToolUse[0].hooks[0].command).toContain("guard-prod.mjs");
  });

  it("refuse une famille qui n'existe pas, au lieu de compiler une vue vide", () => {
    const bad = { ...policy, corpus: { families: ["gate"] } };
    expect(() => buildCorpusSettings({ policy: bad })).toThrow("gate");
  });

  it("chaque commande de hook compilée pour le corpus y est aussi livrée", () => {
    const views = new Map(buildCorpusViews());
    const { hooks } = buildCorpusSettings(readSources());
    for (const { command } of hooks.PreToolUse.flatMap((h) => h.hooks)) {
      expect(command).toMatch(/^node "\$CLAUDE_PROJECT_DIR\/.+"$/);
      expect(views.has(command.slice('node "$CLAUDE_PROJECT_DIR/'.length, -1))).toBe(true);
    }
  });
});

describe("serialise", () => {
  it("emits Prettier-compatible JSON (2-space indent, trailing newline)", () => {
    const out = serialise({ a: { b: 1 } });
    expect(out).toBe('{\n  "a": {\n    "b": 1\n  }\n}\n');
  });
});
