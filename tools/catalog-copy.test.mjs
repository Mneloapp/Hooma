import assert from "node:assert/strict";
import test from "node:test";
import { productCopy, additionalCopy, dimensionLabel, localizedDimensions } from "../lib/catalog-copy.ts";

test("estimated measurements stay approximate and an unlabelled number is never a specification", () => {
  assert.equal(localizedDimensions("11 × 9 × 14",false), "To be confirmed");
  const sample = {x:120,y:70,z:55,unit:"mm"};
  assert.equal(dimensionLabel(sample), "120 × 70 × 55 mm");
  const estimate = dimensionLabel({...sample,approximate:true});
  assert.equal(estimate, dimensionLabel({...sample,source:"catalog_product_auditor"}));
  assert.equal(estimate, dimensionLabel(sample,true));
  assert.equal(localizedDimensions(estimate,true), "დაახლოებით 120 × 70 × 55 მმ");
  assert.equal(localizedDimensions(estimate,false), "Approx. 120 × 70 × 55 mm");
  for (const invalid of [null,{}, {...sample,y:0}, {...sample,z:null}, {...sample,unit:null}, {...sample,x:"xx"}]) {
    assert.equal(dimensionLabel(invalid), "TBD");
  }
});

test("localized copy never falls back to the other language or source instructions", () => {
  const copy = productCopy({
    short_description_ka: "Decorative holder",
    long_description_ka: "ბმული https://example.invalid",
    short_description: "Example.stl",
    long_description: "საგანი PLA",
  });
  assert.match(copy.shortDescriptionKa, /შეკვეთით/);
  assert.equal(copy.longDescriptionKa, "");
  assert.equal(copy.shortDescription, "Made to order by Hooma.");
  assert.equal(copy.longDescription, "");
  assert.equal(productCopy({long_description_ka:"<b>ტექსტი</b>"}).longDescriptionKa, "");
});

test("both languages keep distinct details, without repeating the summary", () => {
  const copy = productCopy({
    short_description_ka: "წიგნის სანიშნი.",
    long_description_ka: "წიგნის  სანიშნი.   ფურცლებს შორის თავსდება.",
    short_description: "Bookmark",
    long_description: "Place it between two pages.",
  });
  assert.equal(additionalCopy(copy.shortDescriptionKa, copy.longDescriptionKa), "ფურცლებს შორის თავსდება.");
  assert.equal(additionalCopy(copy.shortDescription, copy.longDescription), "Place it between two pages.");
  assert.equal(additionalCopy("მაგალითი", " მაგალითი! "), "");
  assert.equal(additionalCopy("Example", "EXAMPLE."), "");
  assert.equal(additionalCopy("Book", "Bookmark"), "Bookmark");
  assert.equal(additionalCopy("Example"), "");
});
