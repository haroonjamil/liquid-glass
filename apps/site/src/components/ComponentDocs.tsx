import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { CodeBlock, CopyIconButton } from "../code-highlight";
import { API } from "../demos/api.generated";
import type { ApiTable } from "../demos/api.generated";
import { COMPONENT_DOCS } from "../demos/docs";
import type { Entry } from "../demos/registry";
import { FileIcon, TerminalIcon } from "../icons";
import { Seg } from "./Seg";

type PackageManager = "pnpm" | "npm" | "yarn" | "bun";
type InstallTab = "command" | "manual";

const PM_STORAGE_KEY = "lg-pm";

const MANAGERS: readonly { readonly id: PackageManager; readonly cmd: string }[] = [
  { id: "pnpm", cmd: "pnpm add @moerat/liquid-glass" },
  { id: "npm", cmd: "npm install @moerat/liquid-glass" },
  { id: "yarn", cmd: "yarn add @moerat/liquid-glass" },
  { id: "bun", cmd: "bun add @moerat/liquid-glass" },
];

const MANUAL_SETUP = `import { GlassScene } from "@moerat/liquid-glass/react";

export function App({ children }: { children: React.ReactNode }) {
  return (
    <GlassScene adaptive>
      {children}
    </GlassScene>
  );
}`;

function readPackageManager(): PackageManager {
  try {
    const raw = localStorage.getItem(PM_STORAGE_KEY);
    if (raw === "pnpm" || raw === "npm" || raw === "yarn" || raw === "bun") return raw;
  } catch {
    // storage unavailable
  }
  return "pnpm";
}

function renderInlineCode(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={`${idx}-${part.length}`} className="inline-chip">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

interface ComponentDocsProps {
  readonly entry: Entry;
  readonly snippet: string;
  readonly style?: CSSProperties;
}

const INSTALL_TABS = [
  { value: "command", label: "Command" },
  { value: "manual", label: "Manual" },
] as const;

const PM_ITEMS = MANAGERS.map((m) => ({ value: m.id, label: m.id }));

/** The usage card shows the import once: above the snippet, unless the snippet has its own. */
function usageOf(importLine: string, snippet: string): string {
  return snippet.trimStart().startsWith("import ") ? snippet : `${importLine}\n\n${snippet}`;
}

// A default that is a value (`"bottom"`, `0`, `false`) reads as code; one that is a phrase
// ("the scene's root element, over the whole page") reads as prose.
const LITERAL_DEFAULT = /^(?:"[^"]*"|-?\d[\d.]*|true|false|null|undefined)$/;

function ApiReference({ tables }: { readonly tables: readonly ApiTable[] }) {
  return (
    <div className="api">
      {tables.map((table) => (
        <div key={table.component} className="api-table">
          {tables.length > 1 && <h3 className="api-component">{table.component}</h3>}
          <dl className="api-rows">
            {table.props.map((prop) => (
              <div key={prop.name} className="api-row">
                <dt className="api-head">
                  <code className="api-name">
                    {prop.name}
                    {prop.required && (
                      <span className="api-req" title="Required">
                        *
                      </span>
                    )}
                  </code>
                  <code className="api-type">{prop.type}</code>
                </dt>
                <dd className="api-desc">
                  {prop.description && <span>{renderInlineCode(prop.description)}</span>}
                  {prop.default && (
                    <span className="api-default">
                      Default{" "}
                      {LITERAL_DEFAULT.test(prop.default) ? (
                        <code>{prop.default}</code>
                      ) : (
                        renderInlineCode(prop.default)
                      )}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

export function ComponentDocs({ entry, snippet, style }: ComponentDocsProps) {
  const [installTab, setInstallTab] = useState<InstallTab>("command");
  const [pm, setPm] = useState<PackageManager>(readPackageManager);

  const doc = COMPONENT_DOCS[entry.id];
  const activeManager = MANAGERS.find((m) => m.id === pm) ?? MANAGERS[0]!;
  const usage = usageOf(doc.importLine, snippet);
  const api = API[entry.id];

  const selectPm = (next: PackageManager) => {
    setPm(next);
    try {
      localStorage.setItem(PM_STORAGE_KEY, next);
    } catch {
      // storage unavailable
    }
  };

  return (
    <div className="doc-sections" data-in="" style={style}>
      <section className="doc-section" aria-labelledby="doc-install-heading">
        <h2 id="doc-install-heading" className="doc-heading">
          Installation
        </h2>

        <Seg
          className="doc-tabs"
          items={INSTALL_TABS}
          value={installTab}
          onChange={setInstallTab}
          label="Installation method"
          variant="underline"
          semantics="tabs"
        />

        {installTab === "command" ? (
          <div className="doc-card doc-panel" key="command">
            <div className="doc-card-head">
              <div className="doc-pm-row">
                <span className="doc-card-icon" aria-hidden="true">
                  <TerminalIcon size={14} />
                </span>
                <Seg items={PM_ITEMS} value={pm} onChange={selectPm} label="Package manager" mono />
              </div>
              <CopyIconButton text={activeManager.cmd} label="Copy install command" />
            </div>
            <div className="doc-card-body">
              <pre className="code-pre">
                <code key={activeManager.id} className="swap-in">
                  {activeManager.cmd}
                </code>
              </pre>
            </div>
          </div>
        ) : (
          <div className="doc-manual doc-panel" key="manual">
            <p className="doc-prose">
              Install <code className="inline-chip">@moerat/liquid-glass</code> in your React 19
              app. Wrap your glass controls and the content behind them in the same{" "}
              <code className="inline-chip">GlassScene</code>. If you use glass throughout your app,
              you can wrap it once at the root.
            </p>
            <div className="doc-card">
              <div className="doc-card-head">
                <div className="doc-file-label">
                  <span className="doc-card-icon" aria-hidden="true">
                    <FileIcon size={13} />
                  </span>
                  <span>App.tsx</span>
                </div>
                <CopyIconButton text={MANUAL_SETUP} label="Copy setup code" />
              </div>
              <div className="doc-card-body">
                <CodeBlock code={MANUAL_SETUP} numbered />
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="doc-section" aria-labelledby="doc-usage-heading">
        <div className="doc-heading-row">
          <h2 id="doc-usage-heading" className="doc-heading">
            Usage
          </h2>
          <CopyIconButton text={usage} label="Copy usage" />
        </div>
        <div className="doc-card">
          <div className="doc-card-body doc-card-solo">
            <CodeBlock code={usage} />
          </div>
        </div>
      </section>

      <section className="doc-section" aria-labelledby="doc-note-heading">
        <h2 id="doc-note-heading" className="doc-heading">
          {doc.noteTitle}
        </h2>

        <div className="doc-prose-group">
          {doc.noteParagraphs.map((paragraph, idx) => (
            <p key={`${entry.id}-note-${idx}`} className="doc-prose">
              {renderInlineCode(paragraph)}
            </p>
          ))}
        </div>

        <div className="doc-card doc-card-spaced">
          <div className="doc-card-head">
            <div className="doc-file-label">
              <span className="doc-card-icon" aria-hidden="true">
                <FileIcon size={13} />
              </span>
              <span>{doc.exampleFile}</span>
            </div>
            <CopyIconButton text={doc.exampleCode} label={`Copy ${doc.exampleFile}`} />
          </div>
          <div className="doc-card-body">
            <CodeBlock code={doc.exampleCode} numbered />
          </div>
        </div>
      </section>

      {api.length > 0 && (
        <section className="doc-section" aria-labelledby="doc-api-heading">
          <h2 id="doc-api-heading" className="doc-heading">
            API reference
          </h2>
          <ApiReference tables={api} />
        </section>
      )}
    </div>
  );
}
