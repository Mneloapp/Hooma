"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "./LanguageProvider";
import { cn } from "@/lib/utils";
import { catalogImageUrl } from "@/lib/catalog-media";

export function ProductImageGallery({ images, name: nameKa, nameEn }: { images: string[]; name: string; nameEn?: string }) {
  const ka = useLanguage().language === "ka";
  const name = ka ? nameKa : nameEn ?? nameKa;
  const lightbox = useRef<HTMLDialogElement>(null);
  const gallery = useRef<HTMLDivElement>(null);
  const uniqueImages = useMemo(() => Array.from(new Set(images)).filter(Boolean), [images]);
  const [active, setActive] = useState(0);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const hasMultiple = uniqueImages.length > 1;

  const goTo = useCallback((index: number) => {
    if (!uniqueImages.length) return;
    setActive((index + uniqueImages.length) % uniqueImages.length);
  }, [uniqueImages.length]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!gallery.current?.contains(event.target as Node)) return;
      if (event.key === "ArrowRight") goTo(active + 1);
      if (event.key === "ArrowLeft") goTo(active - 1);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [active, goTo]);

  const handleTouchEnd = (x: number) => {
    if (touchStart === null || !hasMultiple) return;
    const delta = touchStart - x;
    if (Math.abs(delta) > 36) goTo(active + (delta > 0 ? 1 : -1));
    setTouchStart(null);
  };

  return (
    <div ref={gallery}>
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-xl bg-hooma-panel"
        onTouchStart={(event) => setTouchStart(event.changedTouches[0].clientX)}
        onTouchEnd={(event) => handleTouchEnd(event.changedTouches[0].clientX)}
      >
        <button
          type="button"
          aria-label={ka ? "ფოტოს გადიდება" : "Enlarge photo"}
          onClick={() => lightbox.current?.showModal()}
          className="relative block h-full w-full cursor-zoom-in"
        >
          <Image
            src={catalogImageUrl(uniqueImages[active], 1400)}
            alt={`${name} image ${active + 1}`}
            fill
            priority
            className="object-contain"
            sizes="(min-width: 1024px) 38vw, 100vw"
          />
        </button>
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white/90 text-hooma-text">
          <Maximize2 size={17} />
        </span>
        {hasMultiple && <span className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-hooma-text/80 px-2 py-1 text-xs tabular-nums text-white" aria-live="polite">
          {active + 1} / {uniqueImages.length}
        </span>}
        {hasMultiple ? (
          <>
            <button
              type="button"
              aria-label={ka ? "წინა ფოტო" : "Previous image"}
              onClick={() => goTo(active - 1)}
              className="absolute left-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-hooma-text shadow-sm transition hover:bg-white"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              aria-label={ka ? "შემდეგი ფოტო" : "Next image"}
              onClick={() => goTo(active + 1)}
              className="absolute right-4 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-hooma-text shadow-sm transition hover:bg-white"
            >
              <ChevronRight size={20} />
            </button>
          </>
        ) : null}
      </div>
      {hasMultiple ? (
        <div className="mt-2 flex max-w-full gap-2 overflow-x-auto pb-2 hide-scrollbar">
          {uniqueImages.map((image, index) => (
            <button
              type="button"
              key={image}
              aria-label={(ka ? "ფოტო " : "Image ") + (index + 1)} aria-pressed={index === active}
              onClick={() => goTo(index)}
              className={cn(
                "relative h-16 w-20 shrink-0 sm:h-20 sm:w-24 overflow-hidden rounded-xl border bg-hooma-panel transition",
                active === index ? "border-hooma-accent" : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              <Image src={catalogImageUrl(image, 320)} alt={`${name} thumbnail ${index + 1}`} fill className="object-cover" sizes="128px" />
            </button>
          ))}
        </div>
      ) : null}
        <dialog ref={lightbox} aria-label={name} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-hooma-text/95 p-4 backdrop:bg-black/75"
          onTouchStart={(event) => setTouchStart(event.changedTouches[0].clientX)}
          onTouchEnd={(event) => handleTouchEnd(event.changedTouches[0].clientX)}>
          <button
            type="button"
            aria-label={ka ? "გადიდებული ფოტოს დახურვა" : "Close large image"}
            onClick={() => lightbox.current?.close()}
            className="absolute right-5 top-5 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-hooma-text"
          >
            <X size={20} />
          </button>
          <div className="relative h-full w-full">
            <Image src={catalogImageUrl(uniqueImages[active], 1600)} alt={`${name} large image ${active + 1}`} fill className="object-contain" sizes="100vw" />
          </div>
          {hasMultiple ? (
            <>
              <button
                type="button"
                aria-label={ka ? "წინა ფოტო" : "Previous large image"}
                onClick={() => goTo(active - 1)}
                className="absolute left-5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-hooma-text"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                aria-label={ka ? "შემდეგი ფოტო" : "Next large image"}
                onClick={() => goTo(active + 1)}
                className="absolute right-5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-hooma-text"
              >
                <ChevronRight size={20} />
              </button>
            </>
          ) : null}
        </dialog>
    </div>
  );
}
