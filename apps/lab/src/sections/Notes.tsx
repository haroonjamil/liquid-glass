import {
  GlassComposer,
  GlassConnectionBanner,
  GlassButton,
  GlassNotice,
  GlassSearchField,
  GlassSurface,
} from "@glass-sdk/liquid-glass/react";
import { useEffect, useRef, useState } from "react";
import { Section, Stage } from "../lib/ui";

const initial = ["Pick up film rolls", "Book the train to Paris", "Send Maya the playlist"].map(
  (text, index, entries) => ({ text, id: entries.length - index - 1 }),
);

function Connection() {
  const host = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(0);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setPlay(1);
          observer.disconnect();
        }
      },
      { threshold: 0.7 },
    );
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  return (
    <Stage className="connection-stage" height={208}>
      <div ref={host}>
        {play > 0 && <GlassConnectionBanner key={play} name="Studio Headphones" battery={85} />}
      </div>
      <GlassButton appearance="dark" onClick={() => setPlay((value) => value + 1)}>
        Replay connection
      </GlassButton>
    </Stage>
  );
}

export function Notes() {
  const [notes, setNotes] = useState(initial);
  const [query, setQuery] = useState("");
  const [deleted, setDeleted] = useState<(typeof initial)[number]>();
  const nextId = useRef(initial.length);
  const list = useRef<HTMLUListElement>(null);
  const matches = notes.filter((note) =>
    note.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function reveal() {
    setQuery("");
    list.current?.scrollTo(0, 0);
  }
  return (
    <Section
      id="notes"
      title="Quick notes"
      note="Tap the magnifier to search. Add or delete notes, then reload to reset the list."
    >
      <Stage className="notes-stage" height={430}>
        <div className="notes-stack">
          <GlassSearchField
            expandable
            appearance="dark"
            label="Search notes"
            value={query}
            onValueChange={setQuery}
          />
          <GlassSurface appearance="dark" radius={26} className="notes-panel">
            <header>
              Notes <span aria-live="polite">{matches.length}</span>
            </header>
            <ul ref={list}>
              {matches.map((note) => (
                <li key={note.id}>
                  <span>{note.text}</span>
                  <button
                    type="button"
                    aria-label={`Delete ${note.text}`}
                    onClick={() => {
                      setDeleted(note);
                      setNotes(notes.filter((item) => item.id !== note.id));
                    }}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 6h18M9 6V3h6v3M5.5 6l1 14a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7" />
                    </svg>
                  </button>
                </li>
              ))}
              {!matches.length && (
                <li className="notes-empty">
                  {notes.length ? "No matching notes" : "Write your first note below"}
                </li>
              )}
            </ul>
          </GlassSurface>
          <GlassComposer
            appearance="dark"
            label="New note"
            placeholder="Write a note…"
            sendLabel="Add note"
            onSend={(text) => {
              setNotes([{ id: nextId.current++, text }, ...notes]);
              reveal();
            }}
          />
          {deleted && (
            <GlassNotice
              appearance="dark"
              onDismiss={() => setDeleted(undefined)}
              action={{
                label: "Undo",
                onClick: () => {
                  setNotes([...notes, deleted].sort((a, b) => b.id - a.id));
                  setDeleted(undefined);
                  reveal();
                },
              }}
            >
              Note deleted
            </GlassNotice>
          )}
        </div>
      </Stage>
      <Connection />
    </Section>
  );
}
