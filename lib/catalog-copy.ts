export function dimensionLabel(value: unknown, estimate = false) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "TBD";
  const row = value as Record<string,unknown>;
  if (row.unit !== "mm" && row.unit !== "cm") return "TBD";
  const parts = [row.x, row.y, row.z];
  if (!parts.every(n => (typeof n === "number" || typeof n === "string") &&
    /^\d+(\.\d+)?$/.test(String(n)) && Number.isFinite(Number(n)) && Number(n) > 0)) return "TBD";
  const approx = estimate || String(row.approximate) === "true" || row.source === "catalog_product_auditor";
  return (approx ? "≈ " : "") + parts.join(" × ") + " " + row.unit;
}

export function hasDimensionUnit(label: string) {
  return /^(?:≈ )?\d+(?:\.\d+)? × \d+(?:\.\d+)? × \d+(?:\.\d+)? (?:mm|cm)$/.test(label);
}

export function localizedDimensions(label: string, georgian: boolean) {
  if (!hasDimensionUnit(label)) return georgian ? "დასაზუსტებელია" : "To be confirmed";
  const text = georgian ? label.replace(/ mm$/, " მმ").replace(/ cm$/, " სმ") : label;
  return text.replace(/^≈\s*/, georgian ? "დაახლოებით " : "Approx. ");
}

type CopyFields = {
  short_description?: string | null;
  short_description_ka?: string | null;
  long_description?: string | null;
  long_description_ka?: string | null;
};

const sourceMarker = /https?:\/\/|www\.|[<>]|makerworld|printables\.com|thingiverse|\.(?:stl|3mf)\b/i;

function clean(value: string | null | undefined, language: "ka" | "en") {
  const text = value?.replace(/\s+/gu, " ").trim() ?? "";
  if (sourceMarker.test(text)) return "";
  if (language === "ka") return /[ა-ჰ]/u.test(text) ? text : "";
  return /[a-z]/i.test(text) && !/[ა-ჰ]/u.test(text) ? text : "";
}

export function productCopy(row: CopyFields) {
  return {
    shortDescription: clean(row.short_description, "en") || "Made to order by Hooma.",
    shortDescriptionKa: clean(row.short_description_ka, "ka") || "Hooma ამ პროდუქტს შეკვეთით ამზადებს.",
    longDescription: clean(row.long_description, "en"),
    longDescriptionKa: clean(row.long_description_ka, "ka"),
  };
}

// Importers sometimes store the same paragraph twice or prefix the details with the summary.
export function additionalCopy(summary: string, details?: string) {
  const short = summary.replace(/\s+/gu, " ").trim();
  const long = details?.replace(/\s+/gu, " ").trim() ?? "";
  const key = (s: string) => s.toLowerCase().replace(/[\s\p{P}]/gu, "");
  if (!long || key(short) === key(long)) return "";
  if (short && long.startsWith(short) && /^\s/.test(long.slice(short.length))) {
    return long.slice(short.length).trim();
  }
  return long;
}
