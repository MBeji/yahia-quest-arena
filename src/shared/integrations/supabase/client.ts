// Browser Supabase client — the anon/publishable one, subject to RLS.
//
// NOT generated, despite the header this file used to carry (see the sibling
// note in `auth-middleware.ts`): nothing produces it and `guard-generated.mjs`
// does not list it. Only `types.ts` in this directory is really generated.
//
// The session lives in **localStorage**, so it exists only in the browser. That
// is why `auth-attacher.ts` is a `.client()` middleware, and why an SSR route
// loader cannot fetch authenticated data: the server has no token. See finding
// C1-fe in docs/performance-audit.md before proposing SSR prefetching.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

/**
 * Le `fetch` du client : les réponses du service Auth passent par `auth-fetch.ts`.
 *
 * L'expiration d'une session se compte sur l'horloge de L'APPAREIL (un poste en retard d'une heure
 * envoyait, une heure durant, un jeton déjà mort — 103 « Invalid token », stabilisation 2026-12),
 * et un rafraîchissement refusé est retenu pour la garde de l'espace connecté.
 *
 * Le soin est chargé À LA DEMANDE, et seulement pour un appel au service Auth : ce fichier-ci est
 * dans le bundle d'entrée de chaque page. Si le module ne vient pas (réseau coupé au mauvais
 * moment), la réponse d'origine est rendue telle quelle — le comportement d'avant, jamais pire.
 *
 * `fetch` est lu à l'appel, pas à la création : un `fetch` remplacé plus tard reste celui qui sert.
 */
async function fetchWithAuthCare(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  const href = (input as Request).url ?? String(input);
  return href.includes("/auth/v1/")
    ? import("./auth-fetch").then(
        (care) => care.careForAuthResponse(response, href),
        () => response,
      )
    : response;
}

function createSupabaseClient() {
  // Use import.meta.env for client-side (Vite build-time replacement)
  // Fall back to process.env for SSR (server-side rendering)
  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    const message = `Missing Supabase environment variable(s): ${missing.join(", ")}. Set them in your deployment environment.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: fetchWithAuthCare },
    auth: {
      // Pas d'option `storage` : la bibliothèque prend `localStorage` quand il est joignable et
      // inscriptible, et la mémoire de l'onglet sinon. Lui passer le global `localStorage` lisait
      // ce global sans garde — il lève quand le navigateur refuse le stockage, et la page entière
      // tombait (#1307).
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/shared/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
