"use client";

import { useEffect } from "react";

// When an error appears (anything with role="alert") below or above what's on screen, bring it into
// view, so nobody presses a button and misses the message. Errors already there when the page loads
// are left where they are.
export function AlertInView() {
  useEffect(() => {
    const show = (element: Element) => {
      const box = element.getBoundingClientRect();
      if (box.height === 0) return;
      if (box.top >= 0 && box.bottom <= window.innerHeight) return;
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const observer = new MutationObserver((changes) => {
      for (const change of changes)
        for (const node of change.addedNodes) {
          if (!(node instanceof Element)) continue;
          const alert = node.matches('[role="alert"]') ? node : node.querySelector('[role="alert"]');
          if (alert) return show(alert);
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
