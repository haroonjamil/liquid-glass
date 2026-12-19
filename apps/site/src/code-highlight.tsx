import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "./icons";

type Kind = "kw" | "str" | "num" | "tag" | "attr" | "fn" | "comment" | "punct" | "plain";

interface Token {
  readonly kind: Kind;
  readonly text: string;
}

const KEYWORDS =
  "import|from|export|default|function|return|const|let|var|if|else|new|async|await|type|interface|extends|as|of|in|typeof";

// One pass, first match wins. Order matters: comments and strings before anything that
// could match inside them; JSX tags before plain identifiers.
const RULES: readonly (readonly [Kind | "tagOpen", RegExp])[] = [
  ["comment", /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
  ["str", /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/y],
  ["tagOpen", /<\/?(?=[A-Za-z])/y],
  [
    "num",
    /#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|ms|s|%|em|rem)?\b|\b(?:true|false|null|undefined)\b/y,
  ],
  ["kw", new RegExp(`\\b(?:${KEYWORDS})\\b`, "y")],
  ["attr", /--[\w-]+|[A-Za-z_][\w-]*(?==)|[a-z][\w-]*(?=\s*:(?!:))/y],
  ["fn", /[A-Za-z_$][\w$]*(?=\(|<[\w$|\s]*>\()/y],
  ["punct", /=>|[<>{}()[\]=/,;:.?!*&|+-]/y],
];

function tokenize(code: string): Token[] {
  const out: Token[] = [];
  let plain = "";
  let afterTagOpen = false;
  const flush = () => {
    if (plain) out.push({ kind: "plain", text: plain });
    plain = "";
  };

  for (let i = 0; i < code.length;) {
    if (afterTagOpen) {
      // The name right after `<` or `</` is a tag: a component or an element.
      const name = /[A-Za-z][\w.]*/y;
      name.lastIndex = i;
      const m = name.exec(code);
      afterTagOpen = false;
      if (m) {
        flush();
        out.push({ kind: "tag", text: m[0] });
        i += m[0].length;
        continue;
      }
    }
    let matched = false;
    for (const [kind, re] of RULES) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (!m || m[0].length === 0) continue;
      flush();
      if (kind === "tagOpen") {
        out.push({ kind: "punct", text: m[0] });
        afterTagOpen = true;
      } else {
        out.push({ kind, text: m[0] });
      }
      i += m[0].length;
      matched = true;
      break;
    }
    if (!matched) {
      // Skip a whole identifier at once, so a rule never matches from inside a word.
      const word = /[\w$]+|\s+|./y;
      word.lastIndex = i;
      const m = word.exec(code)!;
      plain += m[0];
      i += m[0].length;
    }
  }
  flush();
  return out;
}

function renderTokens(line: string) {
  return tokenize(line).map((token, idx) =>
    token.kind === "plain" ? (
      token.text
    ) : (
      <span key={`${idx}-${token.kind}-${token.text.length}`} className={`tok-${token.kind}`}>
        {token.text}
      </span>
    ),
  );
}

export function CodeBlock({
  code,
  numbered = false,
}: {
  readonly code: string;
  readonly numbered?: boolean;
}) {
  if (!numbered) {
    return (
      <pre className="code-pre">
        <code>{renderTokens(code)}</code>
      </pre>
    );
  }

  const lines = code.split("\n");
  return (
    <pre className="code-pre code-pre-numbered">
      <code>
        {lines.map((line, idx) => (
          <span key={`${idx + 1}-${line.length}`} className="code-line">
            <span className="code-ln" aria-hidden="true">
              {idx + 1}
            </span>
            <span className="code-line-text">{line ? renderTokens(line) : " "}</span>
          </span>
        ))}
      </code>
    </pre>
  );
}

function useCopyState(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const onCopy = () => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(false);
      timer.current = null;
    }, 1400);
  };

  return { copied, onCopy };
}

/** Copy and check share one cell: copy blurs out as the check draws itself in. */
function CopyGlyph({ copied, size }: { readonly copied: boolean; readonly size: number }) {
  return (
    <span className="copy-glyph" data-copied={copied ? "" : undefined} aria-hidden="true">
      <CopyIcon size={size} />
      <CheckIcon size={size} />
    </span>
  );
}

export function CopyButton({ text }: { readonly text: string }) {
  const { copied, onCopy } = useCopyState(text);

  return (
    <button
      type="button"
      className="copy-pill"
      data-copied={copied ? "" : undefined}
      onClick={onCopy}
      aria-label={copied ? "Copied" : "Copy code"}
    >
      <CopyGlyph copied={copied} size={12} />
      <span className="copy-pill-text" aria-hidden="true">
        <span className="copy-word" data-on={copied ? undefined : ""}>
          Copy
        </span>
        <span className="copy-word" data-on={copied ? "" : undefined}>
          Copied
        </span>
      </span>
    </button>
  );
}

export function CopyIconButton({
  text,
  label = "Copy code",
}: {
  readonly text: string;
  readonly label?: string;
}) {
  const { copied, onCopy } = useCopyState(text);

  return (
    <button
      type="button"
      className="copy-icon-btn"
      data-copied={copied ? "" : undefined}
      onClick={onCopy}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
    >
      <CopyGlyph copied={copied} size={13} />
    </button>
  );
}
