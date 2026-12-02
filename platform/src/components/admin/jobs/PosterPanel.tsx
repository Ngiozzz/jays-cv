"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";

type Props = {
  // The poster as it is now in the form (a new one chosen shows straight away), or null
  url: string | null;
  // How the job shows on the website, behind the "On the website" switch
  site: ReactNode;
  // While the AI reads the poster, a light line moves down it
  scanning?: boolean;
  // Post a job: a job that isn't saved yet
  isNew?: boolean;
};

// Post a job and Edit job: the poster, large beside the form the whole time, so every field can be checked against it.
// Click it to see it full size. Replace and Read with AI use the poster section further down the form.
export function PosterPanel({ url, site, scanning = false, isNew = false }: Props) {
  const [pane, setPane] = useState<"poster" | "site">("poster");
  const [big, setBig] = useState(false);

  useEffect(() => {
    if (!big) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setBig(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [big]);

  const choose = () => document.getElementById("f-poster-file")?.click();
  const toReading = () => document.getElementById("f-poster")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section className="panel poster-panel">
      <div className="views poster-switch" role="group" aria-label="Show">
        <button type="button" aria-pressed={pane === "poster"} onClick={() => setPane("poster")}>
          Poster
        </button>
        <button type="button" aria-pressed={pane === "site"} onClick={() => setPane("site")}>
          On the website
        </button>
      </div>

      {pane === "site" ? (
        <div className="poster-site">
          {site}
          <p className="hint-sm">How the job shows in the list on the website. It updates as you type.</p>
        </div>
      ) : url ? (
        <>
          <button
            type="button"
            className={scanning ? "poster-big scan" : "poster-big"}
            onClick={() => setBig(true)}
            aria-label="See the poster full size"
          >
            <img src={url} alt="Job poster" />
          </button>
          <div className="poster-panel-acts">
            <button type="button" className="btn btn-ghost btn-sm" onClick={toReading}>
              <Icon name="sparkle" size={14} />
              Read with AI
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={choose}>
              Replace
            </button>
            <small>Click to enlarge</small>
          </div>
        </>
      ) : (
        <div className="poster-none">
          <Icon name="image" />
          <p>{isNew ? "No poster with this job" : "No poster saved with this job"}</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={choose}>
            Add the poster
          </button>
        </div>
      )}

      {big && url && (
        <div className="poster-lightbox" role="dialog" aria-label="The poster, full size" onClick={() => setBig(false)}>
          <img src={url} alt="Job poster, full size" />
          <button type="button" className="poster-lightbox-x" aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
      )}
    </section>
  );
}
