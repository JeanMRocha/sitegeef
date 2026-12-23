'use client';

import { useEffect, useRef, useState } from 'react';

type BibliotecaConfigTab = {
  id: string;
  label: string;
};

export function BibliotecaConfigTabs({ tabs }: { tabs: BibliotecaConfigTab[] }) {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id ?? '');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    for (const tab of tabs) {
      const panel = document.getElementById(tab.id);
      if (panel) panel.hidden = tab.id !== activeTab;
    }
  }, [activeTab, tabs]);

  return (
    <div className="biblioteca-config-tabs">
      <div className="admin-context-menu" role="tablist" aria-label="Configurações da Biblioteca">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`biblioteca-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={`admin-context-menu-item${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => {
              const currentIndex = tabs.findIndex((item) => item.id === tab.id);
              const nextIndex = event.key === 'ArrowRight'
                ? (currentIndex + 1) % tabs.length
                : event.key === 'ArrowLeft'
                  ? (currentIndex - 1 + tabs.length) % tabs.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? tabs.length - 1
                      : -1;
              if (nextIndex < 0) return;
              event.preventDefault();
              const nextTab = tabs[nextIndex];
              setActiveTab(nextTab.id);
              tabRefs.current[nextIndex]?.focus();
            }}
            ref={(element) => { tabRefs.current[tabs.findIndex((item) => item.id === tab.id)] = element; }}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}
