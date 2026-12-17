import { EditorState, Compartment } from "@codemirror/state";
import {
  EditorView,
  keymap,
  drawSelection,
  rectangularSelection,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  dropCursor,
  placeholder,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  toggleComment,
} from "@codemirror/commands";
import {
  foldGutter,
  foldKeymap,
  bracketMatching,
  indentOnInput,
  HighlightStyle,
  syntaxHighlighting,
  StreamLanguage,
  indentUnit,
} from "@codemirror/language";
import {
  search,
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  closeSearchPanel,
} from "@codemirror/search";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  completeAnyWord,
} from "@codemirror/autocomplete";
import { tags as t } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { markdown } from "@codemirror/lang-markdown";
import { json } from "@codemirror/lang-json";
import { xml } from "@codemirror/lang-xml";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import {
  c,
  cpp,
  csharp,
  java,
  kotlin,
  dart,
} from "@codemirror/legacy-modes/mode/clike";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { go } from "@codemirror/legacy-modes/mode/go";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { diff } from "@codemirror/legacy-modes/mode/diff";

const legacy = (mode) => () => StreamLanguage.define(mode);
const languages = {
  JavaScript: () => javascript({ jsx: true }),
  TypeScript: () => javascript({ typescript: true }),
  TSX: () => javascript({ jsx: true, typescript: true }),
  HTML: () => html(),
  CSS: () => css(),
  JSON: () => json(),
  XML: () => xml(),
  SQL: () => sql(),
  YAML: () => yaml(),
  Markdown: () => markdown(),
  Rust: () => rust(),
  Python: () => python(),
  C: legacy(c),
  "C++": legacy(cpp),
  "C#": legacy(csharp),
  Java: legacy(java),
  Kotlin: legacy(kotlin),
  Dart: legacy(dart),
  Lua: legacy(lua),
  Luau: legacy(lua),
  PowerShell: legacy(powerShell),
  Shell: legacy(shell),
  Go: legacy(go),
  TOML: legacy(toml),
  INI: legacy(properties),
  Ruby: legacy(ruby),
  Dockerfile: legacy(dockerFile),
  Swift: legacy(swift),
  Diff: legacy(diff),
};
const hl = HighlightStyle.define([
  {
    tag: [
      t.keyword,
      t.modifier,
      t.operatorKeyword,
      t.controlKeyword,
      t.moduleKeyword,
    ],
    color: "var(--syn-key)",
  },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.character, t.url],
    color: "var(--syn-string)",
  },
  {
    tag: [t.number, t.bool, t.null, t.atom, t.constant(t.name)],
    color: "var(--syn-num)",
  },
  {
    tag: [t.comment, t.meta],
    color: "var(--syn-comment)",
    fontStyle: "italic",
  },
  {
    tag: [t.typeName, t.className, t.namespace, t.tagName],
    color: "var(--syn-type)",
  },
  {
    tag: [t.propertyName, t.attributeName, t.labelName, t.variableName],
    color: "var(--syn-name)",
  },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.definition(t.function(t.variableName)),
    ],
    color: "var(--syn-call)",
  },
  { tag: t.heading, fontWeight: "700", color: "var(--accent)" },
  { tag: t.strong, fontWeight: "bold" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.link, textDecoration: "underline" },
  { tag: t.invalid, color: "var(--danger)" },
]);
const mode = new Compartment(),
  wrap = new Compartment(),
  lock = new Compartment();
const language = (name, len) =>
  len > 1000000 ? [] : languages[name]?.() || [];
const wrapping = (enabled) => (enabled ? EditorView.lineWrapping : []);
export function createState(doc, lang, wrapped, update) {
  return EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      rectangularSelection(),
      indentOnInput(),
      bracketMatching(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      syntaxHighlighting(hl),
      EditorState.allowMultipleSelections.of(true),
      EditorState.tabSize.of(4),
      indentUnit.of("    "),
      EditorView.contentAttributes.of({
        "aria-label": "File editor",
        spellcheck: "false",
        autocorrect: "off",
        autocapitalize: "off",
      }),
      placeholder("Start typing…"),
      EditorView.updateListener.of(update),
      wrap.of(wrapping(wrapped)),
      mode.of(language(lang, doc.length)),
      lock.of([]),
      ...(lang === "Plain Text"
        ? []
        : [
            closeBrackets(),
            autocompletion({
              maxRenderedOptions: 16,
              activateOnTyping: doc.length < 300000,
            }),
            EditorState.languageData.of(() => [
              { autocomplete: completeAnyWord },
            ]),
          ]),
      keymap.of([
        { key: "Mod-h", run: openSearchPanel },
        { key: "Mod-/", run: toggleComment },
        ...closeBracketsKeymap,
        ...completionKeymap,
        ...searchKeymap.filter(
          (binding) => binding.key !== "Mod-g" && binding.key !== "Mod-Alt-g",
        ),
        ...historyKeymap,
        ...foldKeymap,
        ...defaultKeymap,
        indentWithTab,
      ]),
    ],
  });
}
export function mount(parent, state) {
  return new EditorView({ parent, state });
}
export function setWrap(view, value) {
  view.dispatch({ effects: wrap.reconfigure(wrapping(value)) });
}
export function setMode(view, lang) {
  view.dispatch({
    effects: mode.reconfigure(language(lang, view.state.doc.length)),
  });
}
export function readOnly(view, yes) {
  view.dispatch({
    effects: lock.reconfigure(
      yes ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [],
    ),
  });
}
export function jump(view, line, column) {
  const l = view.state.doc.line(line);
  view.dispatch({
    selection: { anchor: Math.min(l.to, l.from + column - 1) },
    scrollIntoView: true,
  });
  view.focus();
}
export { openSearchPanel, closeSearchPanel };
