"use client";

import Link from "next/link";

type Tab = { key: string; label: string; href: string; count: number; current: boolean };

// Live / Drafts / Archive. Switching tabs keeps your place: if you'd scrolled into the list, the new
// tab starts from its first row instead of the page jumping back up.
export function JobTabs({ tabs }: { tabs: Tab[] }) {
  const keepPlace = () => {
    const list = document.getElementById("all-jobs");
    if (!list) return;
    const top = list.getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top });
  };
  return (
    <nav className="tabs" aria-label="Show">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          scroll={false}
          onClick={keepPlace}
          aria-current={tab.current ? "page" : undefined}
        >
          {tab.label}
          <span>{tab.count}</span>
        </Link>
      ))}
    </nav>
  );
}
