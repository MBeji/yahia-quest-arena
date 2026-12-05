# Consolidation policy — English (arbiter's decisions, apply as written)

You consolidate one review pass into a list of corrections ready to apply. You are a native English editor: judge
each finding; apply it only if the defect is real. MINIMAL correction: never rewrite a correct sentence.

## Fixed decisions

1. **Variant: British English everywhere** (programme, practise (verb), maths, prioritise, recognised, colour…).
2. **Lexicon** (one term per concept): parcours = **track** (never "path") — but leave the navigation label
   `layout.parcours` ("Adventure") and any text quoting that label untouched (owner's call); classement =
   **leaderboard** (never "ranking" as a noun for the screen); suivi parental = **parent report** ("open the report");
   bilan = **report**; tuteur = **El Ostedh** (proper name — never "the Prof" / "the Teacher"); valider une réponse =
   **Check**; sign in / sign up (never "log in"); school level = **Year N** ("Year 1"), the student's **class**
   (never "grade" for a class; a mark is a **mark**, "mark out of 20"); test de niveau = **placement test**;
   programme scolaire = **curriculum** in prose ("Tunisian school curriculum"), "Programme" stays as the nav label;
   exercices corrigés = **exercises with answers**; correction (of an exam) = **answers**; bulletin = **report card**;
   lycée = **high school** / **secondary school**: pick the majority form in the catalogue and use it everywhere;
   tenu/acquis (placement test) = **solid** (as in the parent report), never "held"; examen blanc = **mock exam**;
   Hall des Héros = **Heroes' Hall**; régularité = **consistency**; streak, coins (lower case), quest, mission,
   the Infinite Dungeon, alliance code, hero class, chapter star, subject seal, mastered, Recall stay as they are.
3. **Frozen plural after an interpolation**: where the number can be 1 (or 0), reword to a number-independent form,
   usually "Label: {n}". Keep EXACTLY the same interpolations (same names, none added, none removed). Leave a plural
   alone when the number is structurally ≥ 2.
4. **Follow the corrected French**: the French source has just been corrected (before/after list in
   scratchpad/fr-review.txt — read it). Where the MEANING of the French changed for a key, the English must say the
   same thing (e.g. guide difficulty rungs = the labels already used in `progress.chapterStars.tier1..4`;
   `arena.subtitle`: the Academy's leaderboard, not "national"; `placement.runner.unanswered`: they will score no
   points; `auth.googleNotConfigured`: no jargon; `explain.lockedChapter`: unlocks the chapter's missions;
   `progress.seal.rule`: you earn a seal when…; settings screen = "Settings" everywhere). Paid wording
   (`subscription.*`, `betaAccess.*`, `layout.subscriptions`): align with the new French — no "premium",
   "subscription", "paid", and no French word left ("parcours", "Concours" → "track", "exam track"). Leave
   `subscription.purchase` untouched.
5. **Typography**: "100%" (no space before %); ASCII apostrophe ' everywhere (no curly ’); quotation marks: the
   majority style already used in the catalogue (check by script) — never « »; "×" for multiplication.
   Title case vs sentence case: sentence case for headings and buttons, except product proper nouns and badge names.
6. **Out of scope**: do NOT touch `auth.errorGeneric` or `auth.oauthErrorPrefix`; P3 findings and `sure:false`
   findings you do not confirm yourself are NOT applied — put them in the "left" list.
7. **Byte budget**: the parent catalogue chunk is at its ceiling. For keys `parent:*`, the sum of UTF-8 byte lengths
   of your final values must be AT LEAST 150 bytes SHORTER than the current ones overall (check by script, report the
   balance; prefer short forms). For `app:*`, the total must not grow by more than 500 bytes.
8. A button or chip label must not grow by more than ~40%.

## Output

JSON array at the path given: `{"key":"<catalogue:path>","lang":"en","current":"<exact current value from the dump>",
"proposed":"<complete final value>","class":"<class>","sev":"P0|P1|P2","why":"<12 words max>"}`. One entry per key.
Check by script before returning: `current` identical to the dump; same `{…}` interpolations in `current` and
`proposed`; no "«»’" and no " %" in `proposed`; `proposed` ≠ `current`; byte balances of rule 7.
Second file `<same name>-left.json`: findings not applied `{"key","why"}`.
Also apply decisions 1, 2 and 5 to keys of the dump that the pass did NOT flag (search the dump by script for each
banned form: program(s)\b, practice as a verb, math\b, path(s) for parcours, ranking, Log in, grade, " %", ’, «) —
the list must leave the whole catalogue compliant.
