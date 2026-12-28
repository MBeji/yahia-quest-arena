// @vitest-environment node
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  forbiddenCommand,
  forbiddenToolCall,
  simpleCommands,
} from "../../../.claude/hooks/guard-prod.mjs";

describe("guard-prod — ce qui est lancé est jugé", () => {
  it.each([
    "npx supabase db push",
    "npx --yes supabase@2 db push --linked",
    "./node_modules/.bin/supabase db reset",
    "cd /repo && SUPABASE_ACCESS_TOKEN=x supabase --debug db push",
    "bash -c 'npx supabase db push'",
    "timeout 60 npx supabase db push | tee log",
    "node scripts/db/push-prod.mjs",
    "node --enable-source-maps ./scripts/db/push-prod.mjs --yes",
    "gh secret delete CLAUDE_CODE_OAUTH_TOKEN",
    "gh workflow run release.yml --ref main",
    "gh workflow run -R o/r db-migrate-prod.yml",
    "gh -R o/r secret delete X",
    // La seule forme qui marche en session cloud, et que les règles `deny` laissaient passer.
    "gh api -X POST repos/o/r/actions/workflows/db-migrate-prod.yml/dispatches -f ref=main",
    'gh api "repos/o/r/actions/workflows/release.yml/dispatches" --method POST -f ref=main',
    "out=$(gh api repos/o/r/actions/workflows/release.yml/dispatches -f ref=main)",
    "gh api -X DELETE repos/o/r/actions/secrets/X",
    "gh api --method DELETE repos/o/r/actions/secrets/X",
    "curl -X POST https://api.github.com/repos/o/r/actions/workflows/release.yml/dispatches",
  ])("refuse : %s", (command) => {
    expect(forbiddenCommand(command)).not.toBeNull();
  });

  it.each([
    // Citer un interdit n'est pas le lancer.
    'git commit -m "docs: jamais supabase db push ni gh secret delete"',
    "grep -rn 'supabase db push' docs",
    "gh api repos/o/r/issues -f body='voir workflows/release.yml/dispatches, interdit'",
    "cat > note.md <<'EOF2'\nnpx supabase db push\nEOF2",
    "echo node scripts/db/push-prod.mjs",
    // Les voies prévues.
    "npx supabase db diff",
    "npx supabase migration list",
    "npm run e2e:db:push",
    "gh workflow run nightly.yml",
    "gh api -X POST repos/o/r/actions/workflows/apply-content.yml/dispatches -f ref=main",
    "gh api repos/o/r/actions/workflows/db-migrate-prod.yml/runs",
    "gh secret set X",
    "gh api -X DELETE repos/o/r/git/refs/heads/claude/x",
    "",
  ])("laisse passer : %s", (command) => {
    expect(forbiddenCommand(command)).toBeNull();
  });

  it("juge l'outil MCP sur le workflow qu'on lui demande de lancer", () => {
    const tool = "mcp__github__actions_run_trigger";
    const call = (workflow_id, method = "run_workflow") => ({ method, workflow_id });
    expect(forbiddenToolCall(tool, call("release.yml"))).not.toBeNull();
    expect(
      forbiddenToolCall("mcp__plugin_github_github__run_workflow", call("db-migrate-prod.yml")),
    ).not.toBeNull();
    expect(forbiddenToolCall(tool, call("nightly.yml"))).toBeNull();
    expect(
      forbiddenToolCall("mcp__github__actions_get", call("release.yml", "get_workflow")),
    ).toBeNull();
    expect(forbiddenToolCall("mcp__Google_Drive__search_files", call("release.yml"))).toBeNull();
  });

  it("découpe guillemets, enchaînements et heredocs", () => {
    expect(simpleCommands(`a "b c" && d\\ e; f 'g;h'`)).toEqual([
      ["a", "b c"],
      ["d e"],
      ["f", "g;h"],
    ]);
    expect(simpleCommands("cat <<EOF > x\nrm -rf /\nEOF\nls")).toEqual([["cat", ">", "x"], ["ls"]]);
  });
});

describe("le hook, lancé comme Claude Code le lance", () => {
  const hook = resolve(import.meta.dirname, "../../../.claude/hooks/guard-prod.mjs");
  const call = (payload) =>
    spawnSync(process.execPath, [hook], {
      input: typeof payload === "string" ? payload : JSON.stringify(payload),
      encoding: "utf8",
    });

  it("sort en 2 avec sa raison, en 0 sinon — une entrée illisible ne bloque rien", () => {
    const no = call({ tool_name: "Bash", tool_input: { command: "supabase db push" } });
    expect(no.status).toBe(2);
    expect(no.stderr).toContain("DoD §7");
    expect(call({ tool_name: "Bash", tool_input: { command: "ls" } }).status).toBe(0);
    expect(call("pas du json").status).toBe(0);
  });
});
