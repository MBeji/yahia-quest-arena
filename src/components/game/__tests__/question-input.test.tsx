import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

import {
  QuestionInput,
  UNSUPPORTED_ANSWER_CHOICE,
  type QuestionInputLabels,
} from "@/components/game/question-input";

const labels: QuestionInputLabels = {
  numericPlaceholder: "Ta réponse (nombre)",
  numericHint: "Saisis un nombre — ex. 3,14 ou -5",
  numericInvalid: "Entre uniquement un nombre (entier ou décimal).",
  numericSign: "Changer le signe (plus ou moins)",
  orderingHint: "Range dans le bon ordre.",
  matchingHint: "Aligne chaque paire.",
  moveUp: "Monter",
  moveDown: "Descendre",
  multiHint: "Sélectionne TOUTES les bonnes réponses.",
  unsupportedTitle: "⚠️ Question indisponible",
  unsupportedBody: "Ce type de question n'est pas encore pris en charge ici.",
  recallPlaceholder: "Tape ta réponse",
  recallHint: "Tape ta réponse, puis Entrée pour valider.",
  recallInsertChar: "insérer {char}",
  recallKeypadShow: "Clavier arabe",
  recallKeypadHide: "Masquer le clavier",
};

const options = [
  { id: "a", text: "Quatre", displayId: "A" },
  { id: "b", text: "Cinq", displayId: "B" },
];

function renderInput(overrides: Partial<Parameters<typeof QuestionInput>[0]> = {}) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const utils = render(
    <QuestionInput
      questionType="mcq"
      prompt="2+2 ?"
      options={options}
      value={null}
      onChange={onChange}
      onSubmit={onSubmit}
      labels={labels}
      optionClassName={({ isSelected }) => (isSelected ? "is-selected" : "is-idle")}
      optionTrailing={({ isSelected }) => (isSelected ? <span data-testid="trail" /> : null)}
      {...overrides}
    />,
  );
  return { onChange, onSubmit, ...utils };
}

describe("QuestionInput — mcq (historical radiogroup)", () => {
  it("names the group after the prompt's text, never its figure markup", () => {
    renderInput({ prompt: 'Quelle aire ? <svg viewBox="0 0 10 10"><rect width="9" /></svg>' });
    expect(screen.getByRole("radiogroup", { name: "Quelle aire ?" })).toBeInTheDocument();
  });

  it("renders a radiogroup with the display letters and forwards selection", () => {
    const { onChange } = renderInput();
    expect(screen.getByRole("radiogroup", { name: "2+2 ?" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.getByText("Quatre")).toBeInTheDocument();

    fireEvent.click(radios[1]);
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("marks the selected option and applies the surface's styling + trailing node", () => {
    renderInput({ value: "a" });
    const [first, second] = screen.getAllByRole("radio");
    expect(first).toHaveAttribute("aria-checked", "true");
    expect(first.className).toContain("is-selected");
    expect(second.className).toContain("is-idle");
    expect(screen.getByTestId("trail")).toBeInTheDocument();
  });

  it("treats a missing question_type as mcq (old rows keep working — US-4)", () => {
    renderInput({ questionType: null });
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  });
});

describe("QuestionInput — numeric (native entry)", () => {
  // Constat d'audit du 2026-11-22 : le pavé décimal d'iOS n'a pas de touche « moins », donc une
  // réponse négative ne se saisissait pas sur iPhone. Le bouton « ± » la rend possible partout.
  it("le bouton ± bascule le signe de la saisie", () => {
    const { onChange } = renderInput({ questionType: "numeric", options: [], value: "20" });
    fireEvent.click(screen.getByRole("button", { name: labels.numericSign }));
    expect(onChange).toHaveBeenCalledWith("-20");
  });

  it("le bouton ± retire un signe déjà posé, et s'utilise avant de taper", () => {
    const first = renderInput({ questionType: "numeric", options: [], value: "-20" });
    fireEvent.click(screen.getByRole("button", { name: labels.numericSign }));
    expect(first.onChange).toHaveBeenCalledWith("20");
    cleanup();
    const second = renderInput({ questionType: "numeric", options: [], value: "" });
    fireEvent.click(screen.getByRole("button", { name: labels.numericSign }));
    expect(second.onChange).toHaveBeenCalledWith("-");
  });

  it("ramène le signe moins typographique au tiret que le serveur attend", () => {
    const { onChange } = renderInput({ questionType: "numeric", options: [] });
    fireEvent.change(screen.getByTestId("numeric-answer-input"), { target: { value: "\u221220" } });
    expect(onChange).toHaveBeenCalledWith("-20");
  });

  it("renders a hard-LTR decimal input and forwards typed text", () => {
    const { onChange } = renderInput({ questionType: "numeric", options: [], rtl: true });
    const input = screen.getByTestId("numeric-answer-input");
    // R-4: numbers are standard LTR notation even inside an RTL subject.
    expect(input).toHaveAttribute("dir", "ltr");
    expect(input).toHaveAttribute("inputmode", "decimal");
    fireEvent.change(input, { target: { value: "3,14" } });
    expect(onChange).toHaveBeenCalledWith("3,14");
  });

  it("shows the invalid warning for a malformed value and blocks Enter", () => {
    const { onSubmit } = renderInput({ questionType: "numeric", options: [], value: "abc" });
    const input = screen.getByTestId("numeric-answer-input");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(labels.numericInvalid)).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits a well-formed value on Enter", () => {
    const { onSubmit } = renderInput({ questionType: "numeric", options: [], value: "-5.5" });
    expect(screen.getByText(labels.numericHint)).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId("numeric-answer-input"), { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

// Audit d'affichage (#1228) — `numeric-input-name-and-live-error` et
// `question-hints-contrast-aa`.
describe("QuestionInput — numeric : nom, consigne et erreur annoncée", () => {
  it("le champ porte la question pour nom et la consigne pour description", () => {
    renderInput({ questionType: "numeric", options: [] });
    const input = screen.getByRole("textbox", { name: "2+2 ?" });
    expect(input).toHaveAccessibleDescription(labels.numericHint);
  });

  it("l'erreur de format remplace la consigne DANS une région vivante déjà montée", () => {
    const { rerender } = renderInput({ questionType: "numeric", options: [] });
    const region = screen.getByText(labels.numericHint);
    expect(region).toHaveAttribute("aria-live", "polite");

    rerender(
      <QuestionInput
        questionType="numeric"
        prompt="2+2 ?"
        options={[]}
        value="abc"
        onChange={vi.fn()}
        labels={labels}
        optionClassName={() => ""}
      />,
    );
    // Même nœud : c'est son changement de texte que le lecteur d'écran annonce.
    expect(region).toHaveTextContent(labels.numericInvalid);
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription(labels.numericInvalid);
    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  });

  it("la consigne est à l'encre pleine : plus d'opacité qui la passe sous le contraste AA", () => {
    renderInput({ questionType: "numeric", options: [] });
    // 3,27:1 mesuré à /70 en thème clair, 6,48:1 à l'encre pleine.
    expect(screen.getByText(labels.numericHint).className).not.toMatch(/muted-foreground\/\d/);
  });
});

describe("QuestionInput — multi (B3 checkbox list)", () => {
  const multiOptions = [
    { id: "a", text: "vrai 1", displayId: "A" },
    { id: "b", text: "faux", displayId: "B" },
    { id: "c", text: "vrai 2", displayId: "C" },
  ];

  it("renders the explicit select-ALL mention (US-3) and a checkbox group", () => {
    renderInput({ questionType: "multi", options: multiOptions, value: null });
    expect(screen.getByText(labels.multiHint)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "2+2 ?" })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  });

  it("toggling a checkbox emits the sorted CSV of checked ids", () => {
    // renderInput's <QuestionInput> is uncontrolled across clicks (its `value`
    // prop doesn't update itself), so simulate the parent re-rendering with
    // the previous onChange result to accumulate a second selection.
    const { onChange, rerender } = renderInput({
      questionType: "multi",
      options: multiOptions,
      value: null,
    });
    fireEvent.click(screen.getAllByRole("checkbox")[2]); // c
    expect(onChange).toHaveBeenLastCalledWith("c");

    rerender(
      <QuestionInput
        questionType="multi"
        prompt="2+2 ?"
        options={multiOptions}
        value="c"
        onChange={onChange}
        labels={labels}
        optionClassName={() => ""}
      />,
    );
    fireEvent.click(screen.getAllByRole("checkbox")[0]); // a
    expect(onChange).toHaveBeenLastCalledWith("a,c");
  });

  it("un-checking removes the id from the CSV", () => {
    const { onChange } = renderInput({
      questionType: "multi",
      options: multiOptions,
      value: "a,c",
    });
    fireEvent.click(screen.getAllByRole("checkbox")[0]); // uncheck a
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("marks checked boxes from the current value", () => {
    renderInput({ questionType: "multi", options: multiOptions, value: "a,c" });
    const [a, b, c] = screen.getAllByRole("checkbox");
    expect(a).toHaveAttribute("aria-checked", "true");
    expect(b).toHaveAttribute("aria-checked", "false");
    expect(c).toHaveAttribute("aria-checked", "true");
  });
});

describe("QuestionInput — B2 boards routing", () => {
  it("routes ordering to the sequencing board", () => {
    renderInput({
      questionType: "ordering",
      options: [
        { id: "a", text: "étape A", displayId: "A" },
        { id: "b", text: "étape B", displayId: "B" },
      ],
    });
    expect(screen.getByTestId("ordering-board")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("routes matching to the pair-alignment board", () => {
    renderInput({
      questionType: "matching",
      options: [
        { id: "l1", text: "gauche 1", displayId: "A" },
        { id: "l2", text: "gauche 2", displayId: "B" },
        { id: "r1", text: "droite 1", displayId: "C" },
        { id: "r2", text: "droite 2", displayId: "D" },
      ],
    });
    expect(screen.getByTestId("matching-board")).toBeInTheDocument();
  });
});

describe("QuestionInput — recall (étude 17 free-text)", () => {
  it("renders a free-text input following the content direction and forwards typed text", () => {
    const { onChange } = renderInput({ variant: "recall", options: [], rtl: true });
    const input = screen.getByTestId("recall-answer-input");
    // R-8: recall follows the CONTENT language direction (unlike numeric).
    expect(input).toHaveAttribute("dir", "rtl");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("spellcheck", "false");
    expect(input).toHaveAttribute("placeholder", labels.recallPlaceholder);
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Paris" } });
    expect(onChange).toHaveBeenCalledWith("Paris");
  });

  it("submits a non-empty answer on Enter but ignores an empty one", () => {
    const blank = renderInput({ variant: "recall", options: [], value: "  " });
    fireEvent.keyDown(blank.getByTestId("recall-answer-input"), { key: "Enter" });
    expect(blank.onSubmit).not.toHaveBeenCalled();

    const filled = renderInput({ variant: "recall", options: [], value: "42" });
    const inputs = filled.getAllByTestId("recall-answer-input");
    fireEvent.keyDown(inputs[inputs.length - 1], { key: "Enter" });
    expect(filled.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("shows the char bar for a non-empty palette and inserts a character at the caret", () => {
    const { onChange } = renderInput({
      variant: "recall",
      options: [],
      value: "e",
      recallChars: ["é", "è"],
    });
    const bar = screen.getByTestId("recall-char-bar");
    expect(bar).toBeInTheDocument();
    const chip = screen.getByRole("button", {
      name: labels.recallInsertChar.replace("{char}", "é"),
    });
    fireEvent.click(chip);
    expect(onChange).toHaveBeenCalledWith("eé");
  });

  it("hides the char bar entirely for an empty palette (e.g. English — R-12)", () => {
    renderInput({ variant: "recall", options: [], recallChars: [] });
    expect(screen.queryByTestId("recall-char-bar")).not.toBeInTheDocument();
  });

  it("wins over questionType — a recall-variant mcq is still free text", () => {
    renderInput({ variant: "recall", questionType: "mcq", options });
    expect(screen.getByTestId("recall-answer-input")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});

describe("QuestionInput — unsupported types (R-3 fallback)", () => {
  it("renders the clean unavailable notice instead of crashing", () => {
    renderInput({ questionType: "essay", options: [] });
    expect(screen.getByTestId("question-unsupported")).toBeInTheDocument();
    expect(screen.getByText(labels.unsupportedTitle)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("auto-fills the sentinel answer so the run stays completable", () => {
    const { onChange } = renderInput({ questionType: "essay", options: [] });
    expect(onChange).toHaveBeenCalledWith(UNSUPPORTED_ANSWER_CHOICE);
  });

  it("does not re-fill once the sentinel is already the value", () => {
    const { onChange } = renderInput({
      questionType: "essay",
      options: [],
      value: UNSUPPORTED_ANSWER_CHOICE,
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});

// Étude 20 lot 5 — le clavier d'appoint arabe.
//
// Il ne s'adresse pas à celui qui a déjà un clavier arabe, mais à l'enfant qui
// n'en a AUCUN : sans les 28 lettres, il tape sa réponse en lettres latines et
// se la voit refuser, quoi qu'il sache. D'où « proposé, jamais imposé » —
// replié par défaut, et absent des langues qui n'en ont pas besoin.

const AR_ROWS = [
  ["ا", "ب", "ت"],
  ["ن", "م", "ل"],
];

describe("QuestionInput — clavier d'appoint (étude 20 lot 5)", () => {
  it("ne s'affiche pas quand la langue n'a pas de clavier", () => {
    renderInput({ variant: "recall", recallKeypadRows: [] });
    expect(screen.queryByTestId("assist-keypad")).not.toBeInTheDocument();
  });

  it("est REPLIÉ par défaut — il propose, il n'impose pas", () => {
    renderInput({ variant: "recall", recallKeypadRows: AR_ROWS, rtl: true });
    expect(screen.getByTestId("assist-keypad-toggle")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /ا/ })).not.toBeInTheDocument();
  });

  it("déplie l'alphabet au clic", () => {
    renderInput({ variant: "recall", recallKeypadRows: AR_ROWS, rtl: true });
    fireEvent.click(screen.getByTestId("assist-keypad-toggle"));
    expect(screen.getByTestId("assist-keypad-toggle")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("insérer ا")).toBeInTheDocument();
    expect(screen.getByLabelText("insérer ل")).toBeInTheDocument();
  });

  it("insère la lettre tapée dans la réponse", () => {
    const { onChange } = renderInput({
      variant: "recall",
      recallKeypadRows: AR_ROWS,
      rtl: true,
      value: "نم",
    });
    fireEvent.click(screen.getByTestId("assist-keypad-toggle"));
    fireEvent.click(screen.getByLabelText("insérer ل"));
    expect(onChange).toHaveBeenCalledWith("نمل");
  });

  it("sert aussi le type natif `short_answer`, pas seulement le mode Rappel", () => {
    renderInput({ questionType: "short_answer", recallKeypadRows: AR_ROWS, rtl: true });
    expect(screen.getByTestId("assist-keypad")).toBeInTheDocument();
  });

  it("reste hors de portée quand la saisie est désactivée", () => {
    renderInput({ variant: "recall", recallKeypadRows: AR_ROWS, rtl: true, disabled: true });
    expect(screen.getByTestId("assist-keypad-toggle")).toBeDisabled();
  });
});

// 2026-12-02 — l'enfant de 6 à 9 ans lit seul un corpus vocalisé : ses options et sa
// saisie numérique suivent l'énoncé en grand corps, face arrondie. Les autres niveaux
// gardent le registre courant, et l'état visuel de l'option (sélection, verdict) reste
// celui que la surface lui donne.
describe("QuestionInput — registre « petit lecteur » (1re-4e de base)", () => {
  it("garde les options courantes hors des quatre premières années", () => {
    renderInput();
    const radio = screen.getAllByRole("radio")[0];
    expect(radio.className).toContain("text-sm");
    expect(radio.className).not.toContain("font-kids");
  });

  it("agrandit les options des petits sans toucher à l'état que la surface leur donne", () => {
    renderInput({ youngReader: true, value: "b" });
    const [idle, selected] = screen.getAllByRole("radio");
    for (const radio of [idle, selected]) {
      expect(radio.className).toContain("font-kids");
      expect(radio.className).toMatch(/sm:text-2xl/);
      expect(radio.className).not.toContain("text-sm");
    }
    expect(idle.className).toContain("is-idle");
    expect(selected.className).toContain("is-selected");
  });

  it("écrit en grand la saisie numérique des petits", () => {
    renderInput({ questionType: "numeric", youngReader: true });
    const input = screen.getByTestId("numeric-answer-input");
    expect(input.className).toContain("font-kids");
    expect(input.className).toContain("text-3xl");
    expect(input.className).not.toContain("font-mono");
  });
});
