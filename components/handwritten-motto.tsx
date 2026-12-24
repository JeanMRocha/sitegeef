"use client";

import { useEffect, useState } from "react";

type HandwrittenMottoProps = {
  text: string;
  attribution: string;
};

type Phase = "typing-phrase" | "typing-sig" | "hold" | "evaporating" | "pause";

export function HandwrittenMotto({ text, attribution }: Readonly<HandwrittenMottoProps>) {
  const cleaned = text.trim().replace(/^[“"]+|[”"]+$/g, "");
  const punctuated = /[.!?…]$/.test(cleaned) ? cleaned : `${cleaned}.`;
  const formattedText = `“${punctuated}”`;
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
      setPhraseCount(formattedText.length);
      setSigCount(sigText.length);
      setPhase("hold");
    }
  }, [formattedText.length, sigText.length]);

  useEffect(() => {
    if (reducedMotion) return;

    let timer: number;

    if (phase === "typing-phrase") {
      if (phraseCount < formattedText.length) {
        timer = window.setTimeout(() => setPhraseCount((c) => c + 1), 115);
      } else {
        timer = window.setTimeout(() => setPhase("typing-sig"), 650);
      }
    } else if (phase === "typing-sig") {
      if (sigCount < sigText.length) {
        timer = window.setTimeout(() => setSigCount((c) => c + 1), 105);
      } else {
        timer = window.setTimeout(() => setPhase("hold"), 180);
      }
    } else if (phase === "hold") {
      timer = window.setTimeout(() => setPhase("evaporating"), 4600);
    } else if (phase === "evaporating") {
      timer = window.setTimeout(() => {
        setPhraseCount(0);
        setSigCount(0);
        setPhase("pause");
      }, 2200);
    } else {
      timer = window.setTimeout(() => setPhase("typing-phrase"), 900);
    }

    return () => window.clearTimeout(timer);
  }, [phase, phraseCount, sigCount, formattedText.length, sigText.length, reducedMotion]);

  const showPhraseCursor = !reducedMotion && phase === "typing-phrase";
  const showSigCursor = !reducedMotion && phase === "typing-sig";

  return (
    <blockquote
      className={`story-motto handwritten-motto${phase === "evaporating" ? " is-evaporating" : ""}`}
      aria-label={`${formattedText} — ${attribution}`}
    >
      <span className="handwritten-phrase" aria-hidden="true">
        {formattedText.slice(0, phraseCount)}
        {showPhraseCursor && <span className="handwritten-cursor" />}
      </span>

      <span className="handwritten-sig-row" aria-hidden="true">
        <em className="handwritten-signature">
          {sigText.slice(0, sigCount)}
          {showSigCursor && <span className="handwritten-cursor handwritten-cursor--sm" />}
        </em>
      </span>
    </blockquote>
  );
}
