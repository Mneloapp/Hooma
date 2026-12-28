"use client";

import { cn } from "@/lib/utils";
import { productColorHex } from "@/data/product-colors";
import { useLanguage } from "./LanguageProvider";

const colorNamesEn: Record<string, string> = {
  "თეთრი": "White", "შავი": "Black", "ნაცრისფერი": "Gray", "ბეჟი": "Beige",
  "წითელი": "Red", "ლურჯი": "Blue", "მწვანე": "Green", "ყვითელი": "Yellow",
  "ნარინჯისფერი": "Orange", "იისფერი": "Purple", "ვარდისფერი": "Pink", "ყავისფერი": "Brown",
};

export function SwatchSelector({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const { language } = useLanguage();
  const colorMode = label.toLowerCase().includes("color") || label.includes("ფერი");

  return (
    <div>
      <p className="mb-3 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            aria-pressed={value === option}
            type="button"
            onClick={() => onChange(option)}
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm transition",
              value === option ? "border-hooma-accent bg-hooma-accent/10" : "border-hooma-text/10 bg-white hover:border-hooma-accent/50",
            )}
          >
            {colorMode ? <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: productColorHex(Object.keys(colorNamesEn).find(ka => colorNamesEn[ka].toLowerCase() === option.toLowerCase()) ?? option) }} /> : null}
            {language === "en" ? colorNamesEn[option] ?? option : option}
          </button>
        ))}
      </div>
    </div>
  );
}
