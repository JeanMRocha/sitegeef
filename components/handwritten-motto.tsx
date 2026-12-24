"use client";

import { useEffect, useState } from "react";

type HandwrittenMottoProps = {
  text: string;
  attribution: string;
};

type Phase = "typing-phrase" | "typing-sig" | "hold" | "evaporating" | "pause";

export function HandwrittenMotto({ text, attribution }: Readonly<HandwrittenMottoProps>) {
  const sigText = `— ${attribution}`;
  const [phase, setPhase] = useState<Phase>("typing-phrase");
  const [phraseCount, setPhraseCount] = useState(0);
  const [sigCount, setSigCount] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setReducedMotion(true);
      setPhraseCount(text.length);
      setSigCount(sigText.length);
      setPhase("hold");
    }
  }, [text.length, sigText.length]);

  useEffect(() => {
    if (reducedMotion) return;

    let timer: number;

    if (phase === "typing-phrase") {
      if (phraseCount < text.length) {
        timer = window.setTimeout(() => setPhraseCount((c) => c + 1), 66);
      } else {
        timer = window.setTimeout(() => setPhase("typing-sig"), 340);
      }
    } else if (phase === "typing-sig") {
      if (sigCount < sigText.length) {
        timer = window.setTimeout(() => setSigCount((c) => c + 1), 58);
      } else {
        timer = window.setTimeout(() => setPhase("hold"), 100);
      }
    } else if (phase === "hold") {
      timer = window.setTimeout(() => setPhase("evaporating"), 2900);
    } else if (phase === "evaporating") {
      timer = window.setTimeout(() => {
        setPhraseCount(0);
        setSigCount(0);
        setPhase("pause");
      }, 1150);
    } else {
      timer = window.setTimeout(() => setPhase("typing-phrase"), 420);
    }

    return () => window.clearTimeout(timer);
  }, [phase, phraseCount, sigCount, text.length, sigText.length, reducedMotion]);

  const showFlourish = !reducedMotion && (phase === "hold" || phase === "evaporating") || (reducedMotion && sigCount === sigText.length);
  const showPhraseCursor = !reducedMotion && phase === "typing-phrase";
  const showSigCursor = !reducedMotion && phase === "typing-sig";

  return (
    <blockquote
      className={`story-motto handwritten-motto${phase === "evaporating" ? " is-evaporating" : ""}`}
      aria-label={`${text} — ${attribution}`}
    >
      <span className="handwritten-phrase" aria-hidden="true">
        {text.slice(0, phraseCount)}
        {showPhraseCursor && <span className="handwritten-cursor" />}
      </span>

      <span className="handwritten-sig-row" aria-hidden="true">
        <em className="handwritten-signature">
          {sigText.slice(0, sigCount)}
          {showSigCursor && <span className="handwritten-cursor handwritten-cursor--sm" />}
        </em>
        {showFlourish && (
          <svg
            className="handwritten-flourish"
            width="86"
            height="12"
            viewBox="0 0 86 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 8.5C22 3 52 2.5 84 6.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
    </blockquote>
  );
}
