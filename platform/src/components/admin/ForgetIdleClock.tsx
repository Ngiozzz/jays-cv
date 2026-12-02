"use client";

import { useEffect } from "react";
import { LAST_ACTIVE_KEY } from "./idle";

// On the sign-in page: the next sign-in starts a fresh idle clock (see IdleSignOut), instead of
// finding the old one from hours ago and signing straight out again
export function ForgetIdleClock() {
  useEffect(() => window.localStorage.removeItem(LAST_ACTIVE_KEY), []);
  return null;
}
