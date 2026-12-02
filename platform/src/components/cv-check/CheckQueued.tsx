"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { followCvCheckAction } from "@/app/(public)/[tenant]/check/actions";

// On the feedback page of a paid check the AI hasn't read yet: asks the server now and then (which
// tries the reading again once the AI is back) and shows the feedback when it's ready
export function CheckQueued({ checkId }: { checkId: string }) {
  const router = useRouter();
  useEffect(() => {
    const ask = async () => {
      const progress = await followCvCheckAction(checkId, "").catch(() => null);
      if (progress && "state" in progress && (progress.state === "done" || progress.state === "error"))
        router.refresh();
    };
    void ask();
    const poll = setInterval(ask, 15_000);
    return () => clearInterval(poll);
  }, [checkId, router]);
  return null;
}
