// Le contrat de forme de `web-push`, tenu contre le VRAI paquet — jamais simulé ici.
//
// Du 2026-11-13 au 2026-12-05, le cron des rappels a planté à chaque passe :
// `web-push` était monté en 4.0 (ESM natif, exports nommés, plus de `default`) et
// `configureVapid` lisait encore `mod.default.setVapidDetails`. Les tests du cron
// simulaient l'ancienne forme CJS, donc restaient verts. Ce fichier ne simule pas
// le paquet : si sa forme change encore, c'est ici que ça rougit, pas en production.
import { generateVAPIDKeys } from "web-push";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("configureVapid — avec le vrai paquet web-push", () => {
  const saved = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it("configure VAPID sans lever quand les trois variables sont présentes", async () => {
    const keys = generateVAPIDKeys();
    process.env.VAPID_SUBJECT = "mailto:test@example.invalid";
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    const { configureVapid } = await import("../push-sender.server");
    await expect(configureVapid()).resolves.toBe(true);
  });

  it("rend false sans charger le paquet quand une variable manque", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    process.env.VAPID_SUBJECT = "mailto:test@example.invalid";
    process.env.VAPID_PUBLIC_KEY = "x";
    const { configureVapid } = await import("../push-sender.server");
    await expect(configureVapid()).resolves.toBe(false);
  });

  it("expose l'API en exports nommés (la forme que lit push-sender)", async () => {
    const mod = await import("web-push");
    expect(typeof mod.setVapidDetails).toBe("function");
    expect(typeof mod.sendNotification).toBe("function");
    expect(typeof mod.WebPushError).toBe("function");
  });
});
