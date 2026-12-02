"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { authClient } from "@/lib/auth-client";
import { countdown, IDLE_MINUTES, idleState, KEEP_ALIVE_MS, LAST_ACTIVE_KEY, type IdleState } from "./idle";

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

function readLastActive(): number {
  const stored = Number(window.localStorage.getItem(LAST_ACTIVE_KEY));
  return Number.isFinite(stored) && stored > 0 ? stored : Date.now();
}

// Signs a team member out after an hour away from the admin. Two minutes before, a box counts
// down with "Stay signed in". The clock is shared by every open tab, and it's checked again the
// moment a sleeping laptop or a hidden tab comes back, so coming back hours later lands on sign-in.
export function IdleSignOut() {
  const [state, setState] = useState<IdleState>({ kind: "active" });
  const dialog = useRef<HTMLDialogElement>(null);
  const lastPing = useRef(0);
  const signingOut = useRef(false);

  useEffect(() => {
    const signOut = async () => {
      if (signingOut.current) return;
      signingOut.current = true;
      try {
        await authClient.signOut();
      } finally {
        window.location.replace("/admin/login?error=idle");
      }
    };

    const check = () => {
      const next = idleState(readLastActive(), Date.now());
      if (next.kind === "out") void signOut();
      setState(next);
    };

    const markActive = () => {
      // Once the warning shows, only the button keeps you in: a stray scroll shouldn't
      if (signingOut.current || idleState(readLastActive(), Date.now()).kind !== "active") return;
      const now = Date.now();
      window.localStorage.setItem(LAST_ACTIVE_KEY, String(now));
      // Busy on one screen with no page loads: renew the server session now and then
      if (now - lastPing.current > KEEP_ALIVE_MS) {
        lastPing.current = now;
        void authClient.getSession();
      }
    };

    // Opening the admin counts as being here, unless this tab was already left too long
    if (idleState(readLastActive(), Date.now()).kind === "active" || !window.localStorage.getItem(LAST_ACTIVE_KEY)) {
      window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    }
    lastPing.current = Date.now();
    check();

    const timer = window.setInterval(check, 1000);
    const onVisible = () => document.visibilityState === "visible" && check();
    ACTIVITY.forEach((name) => window.addEventListener(name, markActive, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      ACTIVITY.forEach((name) => window.removeEventListener(name, markActive, { capture: true }));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, []);

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (state.kind === "warn" && !box.open) box.showModal();
    if (state.kind !== "warn" && box.open) box.close();
  }, [state.kind]);

  const stay = () => {
    const now = Date.now();
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(now));
    lastPing.current = now;
    void authClient.getSession();
    setState({ kind: "active" });
  };

  return (
    <dialog
      ref={dialog}
      className="admin-dialog idle-dialog"
      aria-labelledby="idle-title"
      onCancel={(event) => {
        // Esc means "I'm here"
        event.preventDefault();
        stay();
      }}
    >
      <div className="dialog-body">
        <span className="dialog-icon danger">
          <Icon name="clock" />
        </span>
        <h2 id="idle-title">Are you still there?</h2>
        <p>
          You haven&apos;t used the admin for almost {IDLE_MINUTES} minutes. To keep orders and clients safe, you&apos;ll
          be signed out in <b className="idle-count">{state.kind === "warn" ? countdown(state.leftMs) : "0:00"}</b>.
        </p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-primary" onClick={stay} autoFocus>
            Stay signed in
          </button>
        </div>
      </div>
    </dialog>
  );
}
