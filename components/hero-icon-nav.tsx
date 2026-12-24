"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { PUBLIC_NAV_GROUPS, type PublicNavGroup, type PublicNavGroupKey } from "@/lib/public-nav";

type PopoverPos = {
  top: number;
  left: number;
};

function GroupIcon({ groupKey }: { groupKey: PublicNavGroupKey }) {
  switch (groupKey) {
    case "quem-somos":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
      );
    case "oferecemos":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20.5s-7-4.4-9-8.6A5.3 5.3 0 0 1 12 6.5a5.3 5.3 0 0 1 9 5.4c-2 4.2-9 8.6-9 8.6Z" />
        </svg>
      );
    case "reuniao-publica":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "biblioteca":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
    case "participe":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m12 3 2.3 4.9 5.4.7-3.9 3.8.9 5.4L12 15.2l-4.7 2.6.9-5.4-3.9-3.8 5.4-.7L12 3Z" />
        </svg>
      );
  }
}

export function HeroIconNav() {
  const [activeGroup, setActiveGroup] = useState<PublicNavGroup | null>(null);
  const [popoverPos, setPopoverPos] = useState<PopoverPos>({ top: 0, left: 16 });
  const navRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const updatePosition = useCallback((groupKey: string) => {
    const btn = triggerRefs.current[groupKey];
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popoverWidth = 228;
    const margin = 12;
    const desiredLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const clampedLeft = Math.max(margin, Math.min(window.innerWidth - popoverWidth - margin, desiredLeft));
    setPopoverPos({
      top: rect.bottom + 10,
      left: clampedLeft,
    });
  }, []);

  function toggleGroup(group: PublicNavGroup) {
    if (activeGroup?.key === group.key) {
      setActiveGroup(null);
      return;
    }
    updatePosition(group.key);
    setActiveGroup(group);
  }

  useEffect(() => {
    if (!activeGroup) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveGroup(null);
      }
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (
        navRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setActiveGroup(null);
    }

    function handleReposition() {
      if (activeGroup) {
        updatePosition(activeGroup.key);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("scroll", handleReposition, { passive: true });
    window.addEventListener("resize", handleReposition, { passive: true });

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("scroll", handleReposition);
      window.removeEventListener("resize", handleReposition);
    };
  }, [activeGroup, updatePosition]);

  return (
    <>
      <nav ref={navRef} className="hero-icon-nav" aria-label="Navegação rápida">
        {PUBLIC_NAV_GROUPS.map((group) => {
          const isOpen = activeGroup?.key === group.key;
          return (
            <button
              key={group.key}
              ref={(el) => {
                triggerRefs.current[group.key] = el;
              }}
              type="button"
              className={`hero-icon-btn${isOpen ? " is-active" : ""}`}
              aria-expanded={isOpen}
              aria-haspopup="menu"
              onClick={() => toggleGroup(group)}
            >
              <span className="hero-icon-circle" aria-hidden="true">
                <GroupIcon groupKey={group.key} />
              </span>
              <span className="hero-icon-label">{group.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {activeGroup && typeof document !== "undefined" && createPortal(
        <div
          ref={popoverRef}
          className="hero-icon-popover"
          role="menu"
          aria-label={activeGroup.label}
          style={{ top: `${popoverPos.top}px`, left: `${popoverPos.left}px` }}
        >
          {activeGroup.links.map((item) => (
            <Link
              key={`${activeGroup.key}-${item.href}`}
              href={item.href}
              role="menuitem"
              className="hero-icon-popover-link"
              target={item.openInNewTab ? "_blank" : undefined}
              rel={item.openInNewTab ? "noopener noreferrer" : undefined}
              onClick={() => setActiveGroup(null)}
            >
              {item.label}
            </Link>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
