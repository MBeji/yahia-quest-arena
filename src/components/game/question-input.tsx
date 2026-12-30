import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { extractFigure } from "@/shared/lib/figure";
import { isMathExpression, isRtlText } from "@/shared/lib/utils";
import {
  isValidAnswerFormat,
  normalizeNumericEntry,
  toggleNumericSign,
  UNSUPPORTED_ANSWER_CHOICE,
} from "@/shared/lib/answer-formats";
import { OptionContent } from "@/components/ui/svg-figure";
import { MatchingBoard, OrderingBoard } from "@/components/game/question-boards";
import type { DisplayOption } from "@/shared/lib/question-utils";

// =============================================================================
// <QuestionInput> — the per-type answer input (Tier B, phase B1).
//
// One renderer for BOTH gameplay surfaces (quest player and dungeon): the
// surface passes its own option styling/trailing indicators, the component owns
// the per-type switch. Types:
//   * 'mcq' (default) — the historical radiogroup of option buttons;
//   * 'numeric'       — a free numeric entry (mobile decimal keyboard, always
//                       LTR even inside an RTL subject — R-4);
//   * 'ordering'      — drag-&-drop (or arrow) sequencing board (phase B2);
//   * 'matching'      — drag-&-drop (or arrow) pair-alignment board (phase B2);
//   * 'multi'         — checkbox list, explicit "select ALL" mention (phase B3);
//   * anything else   — the R-3 fallback: a clean "unavailable" notice that
//                       auto-fills a sentinel answer so the run stays
//                       completable (the sentinel scores as wrong server-side).
// =============================================================================

export { UNSUPPORTED_ANSWER_CHOICE };

/** Content-language labels the input needs (from buildQuestLabels or t.*). */
export type QuestionInputLabels = {
  numericPlaceholder: string;
  numericHint: string;
  numericInvalid: string;
  numericSign: string;
  orderingHint: string;
  matchingHint: string;
  moveUp: string;
  moveDown: string;
  multiHint: string;
  unsupportedTitle: string;
  unsupportedBody: string;
  // Recall mode (étude 17) — only the free-text input pieces are needed here.
  recallPlaceholder: string;
  recallHint: string;
  recallInsertChar: string;
  /** Clavier d'appoint (étude 20 lot 5) : libellés du repli/dépli. */
  recallKeypadShow: string;
  recallKeypadHide: string;
};

export type McqOptionRender = { option: DisplayOption; isSelected: boolean };

export type QuestionInputProps = {
  /** questions.question_type — anything unknown renders the R-3 fallback. */
  questionType: string | null | undefined;
  /**
   * Play variant (étude 17). In "recall" the input is a free-text field (no
   * options), regardless of `questionType` (the recall play set is served as
   * mcq prompts). Defaults to "classic".
   */
  variant?: "classic" | "recall";
  /** Accessible name of the radiogroup: the question prompt, whose embedded
   *  figure (if any) is dropped — a screen reader would read its markup aloud. */
  prompt: string;
  /** Shuffled display options — mcq only (ignored by other types). */
  options: DisplayOption[];
  /** Current answer: an option id (mcq) or the typed number (numeric). */
  value: string | null;
  onChange: (choice: string) => void;
  /** Numeric only: Enter submits when the current value is well-formed. */
  onSubmit?: () => void;
  disabled?: boolean;
  /** The subject's content language is RTL (numeric entry stays LTR — R-4). */
  rtl?: boolean;
  labels: QuestionInputLabels;
  /** Recall (étude 17, R-12): the static per-language "extra characters" palette. */
  recallChars?: string[];
  /** Clavier d'appoint (étude 20 lot 5) : lignes de touches, vide = pas de clavier. */
  recallKeypadRows?: string[][];
  /** Per-surface mcq option styling (quest vs boss vs dungeon feedback). */
  optionClassName: (state: McqOptionRender) => string;
  /** Per-surface trailing indicator (check / correct / wrong icons). */
  optionTrailing?: (state: McqOptionRender) => ReactNode;
  /**
   * Registre « petit lecteur » (1ʳᵉ-4ᵉ de base, `getExercise().youngReader`) : options et
   * saisie numérique en grand corps, face arrondie `font-kids` — le pendant de
   * l'énoncé de `question-prompt.tsx`. Absent = registre courant.
   */
  youngReader?: boolean;
};

/**
 * Les classes du registre « petit lecteur », ici et nulle part ailleurs. Interligne
 * ≈ 1,9 : les options sont courtes mais vocalisées (fatḥa, kasra, shadda) ; aucun
 * interlettrage négatif (il casse la liaison des lettres arabes).
 */
const YOUNG = {
  option: "rounded-2xl px-5 py-4 font-kids text-xl font-semibold leading-[1.9] sm:text-2xl",
  badge: "h-9 w-9 rounded-full text-sm",
  numeric: "font-kids text-3xl font-bold",
} as const;

export function QuestionInput({ prompt, ...rest }: QuestionInputProps) {
  const props = { ...rest, prompt: extractFigure(prompt).text };
  // Recall (étude 17) overrides the per-type input: a mastered QCM is replayed
  // as free text, so the variant wins over questionType.
  if (props.variant === "recall") return <FreeTextInput {...props} />;
  const type = props.questionType ?? "mcq";
  // `short_answer` (étude 20 R-11) : MÊME champ que le Rappel, sans bandeau ni
  // multiplicateur — c'est une question normale de la mission, pas un mode.
  if (type === "short_answer") return <FreeTextInput {...props} />;
  if (type === "numeric") return <NumericInput {...props} />;
  if (type === "ordering") return <OrderingBoard {...props} />;
  if (type === "matching") return <MatchingBoard {...props} />;
  if (type === "multi") return <MultiSelect {...props} />;
  if (type !== "mcq") return <UnsupportedQuestion {...props} />;
  return <McqInput {...props} />;
}

function McqInput({
  prompt,
  options,
  value,
  onChange,
  disabled,
  optionClassName,
  optionTrailing,
  youngReader,
}: QuestionInputProps) {
  return (
    <div className="mt-6 space-y-3" role="radiogroup" aria-label={prompt}>
      {options.map((option) => {
        const state: McqOptionRender = { option, isSelected: value === option.id };
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={state.isSelected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={`flex w-full items-center justify-between gap-3 border text-start transition-all duration-200 ${youngReader ? YOUNG.option : "rounded-xl px-4 py-3.5 text-sm"} ${optionClassName(state)}`}
          >
            <span
              className="flex min-w-0 items-center gap-3"
              dir={
                isMathExpression(option.text) ? "ltr" : isRtlText(option.text) ? "rtl" : undefined
              }
            >
              <span
                className={`grid shrink-0 place-items-center border border-current font-mono uppercase ${youngReader ? YOUNG.badge : "h-7 w-7 rounded-md text-xs"}`}
              >
                {option.displayId}
              </span>
              <OptionContent raw={option.text} />
            </span>
            {optionTrailing?.(state)}
          </button>
        );
      })}
    </div>
  );
}

function NumericInput({
  prompt,
  value,
  onChange,
  onSubmit,
  disabled,
  rtl,
  labels,
  youngReader,
}: QuestionInputProps) {
  const raw = value ?? "";
  const invalid = raw.trim().length > 0 && !isValidAnswerFormat("numeric", raw);
  const hintId = useId();
  return (
    <div className="mt-6">
      {/* Numbers are standard notation in every language (Western digits, LTR),
          so the entry is hard-LTR even inside an RTL subject (R-4). */}
      <div className="flex items-stretch gap-2" dir="ltr">
        {/* Le pavé décimal d'iOS n'a pas de touche « moins » : sans ce bouton, une réponse
            négative ne se saisit pas sur iPhone (constat d'audit du 2026-11-22). */}
        <button
          type="button"
          data-testid="numeric-sign-toggle"
          aria-label={labels.numericSign}
          disabled={disabled}
          onClick={() => onChange(toggleNumericSign(raw))}
          className="shrink-0 rounded-xl border border-border bg-surface-2 px-4 font-mono text-lg transition hover:border-primary disabled:opacity-50"
        >
          ±
        </button>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          dir="ltr"
          data-testid="numeric-answer-input"
          // Le champ porte la QUESTION pour nom, comme le groupe d'options d'un QCM : il
          // n'avait que son texte d'exemple, qui disparaît à la première frappe.
          aria-label={prompt}
          aria-describedby={hintId}
          aria-invalid={invalid || undefined}
          placeholder={labels.numericPlaceholder}
          value={raw}
          disabled={disabled}
          onChange={(e) => onChange(normalizeNumericEntry(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !invalid && raw.trim().length > 0) {
              e.preventDefault();
              onSubmit?.();
            }
          }}
          className={`w-full rounded-xl border border-border bg-surface-2 px-4 py-3.5 text-center outline-none transition focus:border-(--gold) focus:bg-surface-3 disabled:opacity-50 ${youngReader ? YOUNG.numeric : "font-mono text-lg"}`}
        />
      </div>
      {/* Région vivante TOUJOURS montée : c'est le changement de son texte qui est
          annoncé — la consigne devient l'erreur sans que rien ne le dise autrement
          qu'en couleur. `polite` : l'erreur de format n'interrompt pas la frappe. */}
      <p
        id={hintId}
        aria-live="polite"
        className={`mt-2 text-xs ${invalid ? "font-semibold text-destructive" : "text-muted-foreground"}`}
        dir={rtl ? "rtl" : undefined}
      >
        {invalid ? labels.numericInvalid : labels.numericHint}
      </p>
    </div>
  );
}

/**
 * Champ de saisie libre — partagé par le mode Rappel (étude 17) et le type
 * natif `short_answer` (étude 20 lot 7). Un seul composant, donc un seul jeu
 * d'attributs : direction suivant la langue du CONTENU, autocomplétion et
 * correcteur coupés (le clavier du téléphone ne doit pas souffler la réponse),
 * Entrée = valider, et la même barre de caractères d'appoint par langue.
 */
function FreeTextInput({
  value,
  onChange,
  onSubmit,
  disabled,
  rtl,
  labels,
  recallChars = [],
  recallKeypadRows = [],
  prompt,
}: QuestionInputProps) {
  const raw = value ?? "";
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-6">
      {/* A free-text answer replaces the options. Unlike
          `numeric`, the field follows the CONTENT language's direction (R-8) —
          Arabic answers are typed RTL. Autocomplete/correct/spellcheck are off
          so the phone keyboard can't suggest the answer. */}
      <input
        ref={inputRef}
        type="text"
        inputMode="text"
        dir={rtl ? "rtl" : "ltr"}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-testid="recall-answer-input"
        aria-label={prompt}
        placeholder={labels.recallPlaceholder}
        value={raw}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && raw.trim().length > 0) {
            e.preventDefault();
            onSubmit?.();
          }
        }}
        className="w-full rounded-xl border border-border bg-surface-2 px-4 py-3.5 text-lg outline-none transition focus:border-(--gold) focus:bg-surface-3 disabled:opacity-50"
      />
      <RecallCharBar
        chars={recallChars}
        rtl={rtl}
        disabled={disabled}
        insertLabel={labels.recallInsertChar}
        inputRef={inputRef}
        value={raw}
        onChange={onChange}
      />
      <AssistKeypad
        rows={recallKeypadRows}
        rtl={rtl}
        disabled={disabled}
        insertLabel={labels.recallInsertChar}
        showLabel={labels.recallKeypadShow}
        hideLabel={labels.recallKeypadHide}
        inputRef={inputRef}
        value={raw}
        onChange={onChange}
      />
      <p className="mt-2 text-xs text-muted-foreground" dir={rtl ? "rtl" : undefined}>
        {labels.recallHint}
      </p>
    </div>
  );
}

/**
 * Recall "extra characters" bar (étude 17, R-12): a static per-language row of
 * tappable chips that insert a hard-to-type character at the caret, keeping
 * focus on the input. The palette is STATIC (never derived from the answer —
 * that would leak it). Empty palette (e.g. English) → renders nothing.
 */
/**
 * Insère un caractère à la position du curseur et y replace le caret.
 * Partagé par la barre de caractères et le clavier d'appoint : les deux
 * écrivent dans le même champ, il n'y a aucune raison d'en avoir deux copies.
 */
function makeInserter(
  inputRef: React.RefObject<HTMLInputElement | null>,
  value: string,
  onChange: (choice: string) => void,
) {
  return (char: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + char + value.slice(end));
    // Restore focus and place the caret after the inserted character once React
    // has committed the new value.
    const caret = start + char.length;
    requestAnimationFrame(() => {
      const node = inputRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
  };
}

/**
 * Clavier d'appoint (étude 20 lot 5) — l'alphabet entier, replié par défaut.
 *
 * Il ne s'adresse pas à celui qui a déjà un clavier arabe : il s'adresse à
 * l'enfant qui n'en a AUCUN et qui, sans lui, tape sa réponse en lettres
 * latines et se la voit refuser. D'où le repli par défaut — proposé, jamais
 * imposé — et l'absence totale de lien avec la réponse attendue.
 */
export function AssistKeypad({
  rows,
  rtl,
  disabled,
  insertLabel,
  showLabel,
  hideLabel,
  inputRef,
  value,
  onChange,
}: {
  rows: string[][];
  rtl?: boolean;
  disabled?: boolean;
  insertLabel: string;
  showLabel: string;
  hideLabel: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (choice: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (rows.length === 0) return null;
  const insert = makeInserter(inputRef, value, onChange);
  return (
    <div className="mt-3" dir={rtl ? "rtl" : "ltr"} data-testid="assist-keypad">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen((v: boolean) => !v)}
        data-testid="assist-keypad-toggle"
        className="rounded-lg border border-border bg-surface-1 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-(--gold)/60 hover:text-foreground disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
      >
        {open ? hideLabel : showLabel}
      </button>
      {open && (
        <div className="mt-2 space-y-1.5">
          {rows.map((row) => (
            <div key={row.join("")} className="flex flex-wrap gap-1.5">
              {row.map((char) => (
                <button
                  key={char}
                  type="button"
                  disabled={disabled}
                  aria-label={insertLabel.replace("{char}", char)}
                  onClick={() => insert(char)}
                  className="min-w-9 flex-1 rounded-lg border border-border bg-surface-2 px-2 py-2 text-base transition hover:border-(--gold)/60 hover:bg-surface-3 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
                >
                  {char}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RecallCharBar({
  chars,
  rtl,
  disabled,
  insertLabel,
  inputRef,
  value,
  onChange,
}: {
  chars: string[];
  rtl?: boolean;
  disabled?: boolean;
  insertLabel: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (choice: string) => void;
}) {
  if (chars.length === 0) return null;
  const insert = makeInserter(inputRef, value, onChange);
  return (
    <div
      className="mt-3 flex flex-wrap gap-2"
      dir={rtl ? "rtl" : "ltr"}
      data-testid="recall-char-bar"
    >
      {chars.map((char) => (
        <button
          key={char}
          type="button"
          disabled={disabled}
          aria-label={insertLabel.replace("{char}", char)}
          onClick={() => insert(char)}
          className="min-w-9 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-sm transition hover:border-(--gold)/60 hover:bg-surface-3 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
        >
          {char}
        </button>
      ))}
    </div>
  );
}

function MultiSelect({
  prompt,
  options,
  value,
  onChange,
  disabled,
  rtl,
  labels,
}: QuestionInputProps) {
  const checked = useMemo(() => {
    const parts = (value ?? "").replace(/\s+/g, "").split(",").filter(Boolean);
    return new Set(parts);
  }, [value]);

  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    // Sorted CSV — the wire format score_answer/answer_key_display expect.
    onChange([...next].sort().join(","));
  };

  return (
    <div className="mt-6">
      {/* US-3: the "select ALL" instruction is load-bearing — a checkbox list
          is only fair when this is unmistakable. */}
      <p
        className="mb-3 rounded-xl border border-[color:var(--gold)]/40 bg-[color:var(--gold)]/5 px-3 py-2 text-xs font-semibold text-[color:var(--gold)]"
        dir={rtl ? "rtl" : undefined}
      >
        {labels.multiHint}
      </p>
      <div className="space-y-3" role="group" aria-label={prompt}>
        {options.map((option) => {
          const isChecked = checked.has(option.id);
          return (
            <button
              key={option.id}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              disabled={disabled}
              onClick={() => toggle(option.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-start text-sm transition-all duration-200 ${
                isChecked
                  ? "border-(--gold) bg-(--gold)/15"
                  : "border-border bg-surface-2 hover:border-(--gold)/60 hover:bg-surface-3"
              }`}
            >
              <span
                className="flex min-w-0 items-center gap-3"
                dir={
                  isMathExpression(option.text) ? "ltr" : isRtlText(option.text) ? "rtl" : undefined
                }
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${
                    isChecked ? "border-(--gold) bg-(--gold)" : "border-current"
                  }`}
                >
                  {isChecked && (
                    <Check className="h-4 w-4 text-primary-foreground" aria-hidden="true" />
                  )}
                </span>
                <OptionContent raw={option.text} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function UnsupportedQuestion({ value, onChange, rtl, labels }: QuestionInputProps) {
  // Auto-fill the sentinel so the surface's validate button enables and the run
  // stays completable — the sentinel scores as wrong, never crashes (R-3).
  useEffect(() => {
    if (value !== UNSUPPORTED_ANSWER_CHOICE) onChange(UNSUPPORTED_ANSWER_CHOICE);
  }, [value, onChange]);

  return (
    <div
      data-testid="question-unsupported"
      className="mt-6 rounded-2xl border border-[color:var(--gold)]/40 bg-[color:var(--gold)]/5 p-5 text-sm"
      dir={rtl ? "rtl" : undefined}
    >
      <div className="font-display font-bold">{labels.unsupportedTitle}</div>
      <p className="mt-1 text-muted-foreground">{labels.unsupportedBody}</p>
    </div>
  );
}
