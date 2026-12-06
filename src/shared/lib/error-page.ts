/**
 * La page d'erreur du rendu serveur (`server.ts`, `start.ts`) : elle part quand le
 * rendu a échoué, donc sans catalogue ni cookie lu. Comme `public/offline.html`, elle
 * dit la même chose dans les trois langues, empilées — elle était en anglais seul
 * (chantier de stabilisation 2026-12, axe langue, `langue-interface.md`).
 */
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Page non chargée · Page didn't load · لم تُحمَّل الصفحة</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #fafafa; color: #111; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      section + section { margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid #e5e7eb; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #4b5563; margin: 0 0 1rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #111; color: #fff; }
      .secondary { background: #fff; color: #111; border-color: #d1d5db; }
    </style>
  </head>
  <body>
    <div class="card">
      <!-- CSP nonce policy (GAP-022): no inline event handlers. An empty href
           resolves to the current document URL, so it reloads the page. -->
      <section lang="fr" dir="ltr">
        <h1>Cette page ne s'est pas chargée</h1>
        <p>Un problème est survenu de notre côté.</p>
        <div class="actions">
          <a class="primary" href="">Réessayer</a>
          <a class="secondary" href="/">Accueil</a>
        </div>
      </section>
      <section lang="en" dir="ltr">
        <h1>This page didn't load</h1>
        <p>Something went wrong on our end.</p>
        <div class="actions">
          <a class="primary" href="">Try again</a>
          <a class="secondary" href="/">Go home</a>
        </div>
      </section>
      <section lang="ar" dir="rtl">
        <h1>لم تُحمَّل هذه الصفحة</h1>
        <p>حدث خلل من جهتنا.</p>
        <div class="actions">
          <a class="primary" href="">إعادة المحاولة</a>
          <a class="secondary" href="/">الصفحة الرئيسيّة</a>
        </div>
      </section>
    </div>
  </body>
</html>`;
}
