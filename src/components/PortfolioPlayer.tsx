"use client";

import { useRef, useState } from "react";
import type { PortfolioMedia } from "@/lib/portfolio-media";

export default function PortfolioPlayer({ media, title, portrait, label, closeLabel, fallbackLabel, overlay = false }: {
  media: PortfolioMedia;
  title: string;
  portrait: boolean;
  label: string;
  closeLabel: string;
  fallbackLabel: string;
  overlay?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  function show() {
    dialog.current?.showModal();
    setOpen(true);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="dialog" aria-label={`${label} — ${title}`}
        className={overlay
          ? "portfolio-play absolute bottom-4 end-4 z-10"
          : "portfolio-play"}
        onClick={show}>
        <span aria-hidden="true" dir="ltr" className="portfolio-play-icon" /> {label}
      </button>
      <dialog ref={dialog} aria-label={title} onClose={close}
        className="portfolio-dialog overflow-auto border border-neutral-700 bg-neutral-950 p-4 text-neutral-100 shadow-2xl backdrop:bg-black/85">
        <div className="mb-3 flex items-center justify-between gap-5">
          <strong className="min-w-0 break-words">{title}</strong>
          <form method="dialog">
            <button className="btn-secondary whitespace-nowrap" aria-label={closeLabel}>{closeLabel}</button>
          </form>
        </div>
        {open && <div className={portrait ? "portfolio-playback-portrait mx-auto" : "aspect-video w-full"}>
          {media.provider === "hosted"
            ? <video src={media.url} controls playsInline preload="metadata" className="h-full w-full bg-black" aria-label={title} />
            : <iframe src={media.url} title={title} className="h-full w-full bg-black" loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
        </div>}
        <a className="mt-3 inline-block text-sm text-neutral-300 underline hover:text-orange-400"
          href={media.url} target="_blank" rel="noopener noreferrer">{fallbackLabel}</a>
      </dialog>
    </>
  );
}
