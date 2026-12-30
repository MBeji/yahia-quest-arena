# La notation mathématique : ce que l'auteur écrit, ce que l'élève voit

> Pour les auteurs de cours, de résumés et de questions. Le code est dans
> `src/shared/lib/math-notation.ts`, le dessin dans `src/styles.css` (« Notation composée »).
> En service depuis le 2026-12-30.

**Il n'y a rien à apprendre.** On continue d'écrire du texte : l'application le compose. Les cours,
résumés, énoncés, options, indices et explications suivent tous les mêmes règles, en français comme
en arabe. Il n'y a toujours **pas de LaTeX** (`\frac`, `\sqrt` s'afficheraient tels quels).

## Ce qui se compose

| On écrit                               | L'élève voit                                      |
| -------------------------------------- | ------------------------------------------------- |
| `(x + 1)/(x² − 3)`                     | une fraction, sans les parenthèses                |
| `1/2`, `2π/3`, `AB/AC`, `u_C/E`        | une fraction                                      |
| `u_C`, `x_max`, `f′_g(a)`, `u_(n+1)`   | un indice                                         |
| `e^x`, `10^2`, `e^(−t/τ)`, `e^{2x}`    | un exposant                                       |
| `x²`, `uₙ₊₁`                           | inchangé : les signes Unicode restent recommandés |
| `√3`, `√(x² + 1)`, `∛8`                | un radical qui couvre son contenu                 |
| `AB⃗`, `u⃗`, `i⃗` (lettre(s) puis U+20D7) | une flèche sur toute la grandeur                  |
| `lim_{x→+∞}`                           | la condition sous le mot « lim »                  |
| `C_n^p`, `∫_0^{π/2}`                   | l'indice et l'exposant l'un sous l'autre          |

## Ce qui reste sur une ligne, exprès

Quand le texte peut se lire de deux façons, l'application ne choisit pas : elle le laisse tel quel.

| On écrit                                      | Pourquoi                             | Pour obtenir la composition |
| --------------------------------------------- | ------------------------------------ | --------------------------- |
| `1/2x`                                        | la moitié de x, ou l'inverse de 2x ? | `1/(2x)` ou `(1/2)x`        |
| `ln x/x`                                      | le logarithme porte sur quoi ?       | `(ln x)/x`                  |
| `e^2x`                                        | où finit l'exposant ?                | `e^(2x)`                    |
| `√x²`                                         | le carré est-il sous le radical ?    | `√(x²)` ou `(√x)²`          |
| `m/s`, `kg·m²/s²`                             | une unité se lit sur une ligne       | `m·s⁻¹`, si on préfère      |
| `p(A/B)`                                      | une probabilité conditionnelle       | rien à faire                |
| `NH₄⁺/NH₃`                                    | un couple, pas un quotient           | rien à faire                |
| `12/03/1956`, `il/elle`                       | ce n'est pas un calcul               | rien à faire                |
| une fraction dans une fraction ou un exposant | illisible à la taille d'un téléphone | sortir la petite fraction   |

## Trois conseils

- **Des parenthèses autour de tout numérateur ou dénominateur qui n'est pas d'un seul tenant.**
  `x + 1/2` est « x plus un demi » ; `(x + 1)/2` est « x plus un, sur deux ».
- **Un vecteur s'écrit avec sa flèche**, `AB⃗`. Sans elle, `AB` se lit comme une longueur.
- **Une formule importante va seule sur sa ligne**, entre `$$` dans un cours : elle y est plus grande.

## Garanties, et comment les vérifier

- Le texte de la page est **exactement** celui de l'auteur : les signes remplacés par le dessin
  (`/`, `_`, `^`, parenthèses) restent dans la page, masqués à l'œil. Un lecteur d'écran et une copie
  les retrouvent.
- Seuls des `<span class>` sont ajoutés : la liste des balises permises n'a pas changé
  ([`xss-rendering-policy.md`](./xss-rendering-policy.md)).
- Toute modification des règles se compare, ancien rendu contre nouveau, sur **tout** le corpus : même
  texte, et même ordre de lecture en arabe. Ce qui change doit être regardé, pas supposé.
- Cas couverts : `src/shared/lib/__tests__/math-notation.test.ts`.
