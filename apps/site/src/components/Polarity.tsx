import { useState } from "react";
import { SocialIcon } from "../icons";
import { POLARITY } from "../site";
import { enter } from "../motion";

export function Polarity() {
  const [activeId, setActiveId] = useState<string>(POLARITY.views[0].id);
  // The first screen arrives with the figure; only screens the user picks play their own fade.
  const [picked, setPicked] = useState(false);

  return (
    <main className="polarity">
      <div className="sheet-title" data-in="" style={enter(60, 10)}>
        <h1>Polarity</h1>
        <span className="meta-val">{POLARITY.version}</span>
      </div>

      <div className="sheet-copy" data-in="" style={enter(140, 8)}>
        {POLARITY.paragraphs.map((text, index) => (
          <p key={index}>{text}</p>
        ))}
      </div>

      <figure className="polarity-figure" data-in="" style={enter(220, 8)}>
        <div className="well" data-still={picked ? undefined : ""}>
          {POLARITY.views.map((view, index) => (
            <img
              key={view.id}
              src={view.src}
              alt={view.alt}
              decoding="async"
              fetchPriority={index === 0 ? "high" : undefined}
              loading={index === 0 ? undefined : "lazy"}
              data-active={activeId === view.id ? "" : undefined}
            />
          ))}
        </div>
        <figcaption className="figure-bar">
          <div className="figure-views" role="group" aria-label="Polarity screens">
            {POLARITY.views.map((view) => (
              <button
                key={view.id}
                type="button"
                aria-pressed={activeId === view.id}
                onClick={() => {
                  setPicked(true);
                  setActiveId(view.id);
                }}
              >
                {view.label}
              </button>
            ))}
          </div>
          <a
            className="figure-credit"
            href="https://creativecommons.org/licenses/by/3.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Blender open movies, CC BY 3.0
          </a>
        </figcaption>
      </figure>

      <dl className="facts" data-in="" style={enter(300, 4)}>
        {POLARITY.facts.map((fact) => (
          <div key={fact.label} className="fact-row">
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>

      <section className="rows polarity-links" data-in="" style={enter(350, 4)}>
        <h2>Links</h2>
        <ul>
          {POLARITY.links.map((link) => (
            <li key={link.name} className="row">
              <a className="row-social" href={link.href} target="_blank" rel="noopener noreferrer">
                <SocialIcon id={link.icon} size={14} className="social-icon" />
                <span className="name">{link.name}</span>
                <span className="comma">, </span>
                <span className="note" data-handle={link.handle ? "" : undefined}>
                  {link.note}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
