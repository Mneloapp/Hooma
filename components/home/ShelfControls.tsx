"use client";

import { useEffect, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export function ShelfControls({ rail, id }: { rail: RefObject<HTMLUListElement | null>; id: string }) {
  const { language } = useLanguage();
  const [start, setStart] = useState(true);
  const [end, setEnd] = useState(true);

  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    const update = () => {
      setStart(row.scrollLeft <= 1);
      setEnd(row.scrollWidth - row.clientWidth <= row.scrollLeft + 1);
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener("scroll", update, { passive: true });
    return () => {
      row.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [rail]);

  if (start && end) return null;
  const ka = language === "ka";
  return (
    <div className="hidden gap-1 sm:flex">
      {[-1, 1].map(direction => {
        const label = direction === 1 ? (ka ? "შემდეგი ჯგუფი" : "Next group") : (ka ? "წინა ჯგუფი" : "Previous group");
        const Icon = direction === 1 ? ChevronRight : ChevronLeft;
        return (
          <button key={direction} type="button" title={label} aria-label={label} aria-controls={id}
            disabled={direction === 1 ? end : start}
            className="grid size-9 place-items-center rounded-full border border-hooma-text/20 transition enabled:hover:bg-hooma-panel disabled:opacity-30"
            onClick={() => {
              const row = rail.current;
              if (row) row.scrollBy({
                left: direction * row.clientWidth,
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
              });
            }}>
            <Icon size={17} />
          </button>
        );
      })}
    </div>
  );
}
