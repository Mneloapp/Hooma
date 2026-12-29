import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const channels = ["instagram", "facebook", "tiktok"] as const;
export type Channel = typeof channels[number];
export type Card = {
  product_id: string; slug: string; name_ka: string; category_slug: string;
  hero_image: string; price: number | string;
};

export function localSlot(now: Date) {
  const local = new Date(now.getTime() + 4 * 3600000);
  const date = local.toISOString().slice(0, 10);
  return { date, due: local.getUTCHours() >= 19 && local.getUTCHours() < 22 };
}
export function digest(data: string | Buffer) {
  return createHash("sha256").update(data).digest("hex");
}
export function sign(domain: "command" | "photo" | "event", message: string) {
  const key = process.env.CRON_SECRET?.trim();
  if (!key) throw new Error("NOT_CONFIGURED");
  return createHmac("sha256", key).update("hooma/catalog/v1/" + domain + "/" + message).digest("hex");
}
export function validSignature(expected: string, value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
    && timingSafeEqual(Buffer.from(expected), Buffer.from(value));
}
export function photoKey(channel: Channel, date: string) {
  if (!channels.includes(channel) || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error("BAD_SLOT");
  return "organic-v1/" + channel + "/" + date + ".jpg";
}
export function validImage(raw: string, origin: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.port || u.username || u.password || u.hash || raw.length > 1500) return false;
    return (u.origin === origin && u.pathname.startsWith("/storage/v1/object/public/product-media/"))
      || (u.hostname === "makerworld.bblmw.com" && u.pathname.startsWith("/makerworld/"));
  } catch { return false; }
}

// A catalog import can have verified reuse rights without a public byline (e.g. CC0).
// Never infer permission from the name, or put arbitrary source text in the caption.
export function publicCredit(source:{platform:string;creator_name:string|null;license_name:string|null;license_url:string|null},confirmed=false){
  if(source.platform==="hooma")return "";
  const license=[source.license_name,source.license_url].join(" ").toLowerCase().replace(/no attribution required/g,"creator permission");
  if(/non[ -]?commercial|personal use|attribution|creativecommons\.org\/licenses\/by|\bby(?:[-_ ]|$)|\bnc\b|არაკომერც|ავტორის მითითებ/.test(license))return null;
  const name=source.creator_name?.trim()||"";
  if(/^[\p{L}\p{N} _.-]{1,60}$/u.test(name)&&!/www\.|\.[a-z]{2,}|unknown|anonymous|makerworld|\d{7}/i.test(name))return name;
  return confirmed||/cc[ -]?0\b|public[ -]?domain|zero\/1\.0|creator permission|commercial permission|written permission|no attribution required|ნებართვ/.test(license)?"":null;
}
// A missing license label can only rely on a matching admin review AND owner social consent.
export function reviewMatches(source:{id:string;platform:string;source_url:string;verified_by:string|null;verified_at:string|null},review:{
  source_snapshot:unknown;reviewed_at:string;reviewed_by:string;publication_authority_confirmed:boolean
}|null){
  if(!review?.publication_authority_confirmed||!source.verified_by||!source.verified_at
    ||review.reviewed_by!==source.verified_by||Date.parse(review.reviewed_at)!==Date.parse(source.verified_at)
    ||!Array.isArray(review.source_snapshot)||review.source_snapshot.length!==1)return false;
  const row=review.source_snapshot[0];
  return !!row&&row.source_id===source.id&&row.platform===source.platform&&row.source_url===source.source_url;
}
export const collections=[
  ["household","საყოფაცხოვრებო ნივთები","ერთი თავისუფალი კუთხე ფანჯარასთან. რას დადგამდი იქ — მცენარეს თუ ლარნაკს?","სახლისთვის ნივთები ნახე"],
  ["art","ხელოვნება","როცა ოთახში პატარა დეტალის შეცვლა გინდა, ჯერ კედელს შეხედავ თუ თაროს?","დეკორის იდეები ნახე"],
  ["hobbies-diy","ჰობი","რომელი ჰობისთვის გამონახავდი დღეს ერთ თავისუფალ საათს?","იდეები შენი მომდევნო პროექტისთვის ნახე"],
  ["fashion","აქსესუარები","რა არის ის ერთი აქსესუარი, რომელსაც სახლიდან გასვლისას ყოველთვის თან იყოლებ?","აქსესუარები ნახე"],
  ["tools","ხელსაწყოები","სამუშაო მაგიდაზე რომელი ხელსაწყო გაქვს ყოველთვის ხელის გაწვდენაზე?","ხელსაწყოები ნახე"],
  ["education","განათლება","სკოლაში რომელ თემას გაიგებდი უფრო მარტივად, მისი მოდელი ხელში რომ გჭეროდა?","სასწავლო მოდელები ნახე"],
] as const;
export function collectionCopy(slug:string,channel:Channel){
  const row=collections.find(r=>r[0]===slug);
  if(!row)throw new Error("COLLECTION");
  const url="hooma.ge/shop/"+row[0];
  return row[2]+"\n\n"+row[3]+" "+(channel==="facebook"?"https://"+url+"?utm_source=facebook&utm_medium=organic_social&utm_campaign=collections":url)+(channel==="instagram"?"\n\n#Hooma":"");
}
export const editorialDates:Record<string,string>={
  "2026-12-29":"hooma-product-3069734",
  "2026-12-30":"hooma-product-3095373",
  "2026-12-31":"hooma-product-3057764",
};
// Select only practical everyday objects. Copy comes from this reviewed library, never arbitrary descriptions.
const themes: [RegExp, string, string][] = [
  [/სანიშნე/, "წიგნს რომ დახურავ, რით ინიშნავ გვერდს?", "რომელ წიგნში ჩადებდი ამ სანიშნეს?"],
  [/გასაღებ.*(საკიდ|დამჭერ|სადგამ)/, "სახლიდან გასვლისას გასაღებს რამდენჯერ ეძებ?", "შესასვლელთან ერთი ადგილი გასაღებებისთვის."],
  [/(კაბელ|სადენ).*(ორგან|სამაგრ|დამჭერ|საკიდ|დამხვევ)/, "დამტენის კაბელი ისევ მაგიდის უკან ჩავარდა?", "რომელი კაბელი გეხლართება ყველაზე ხშირად?"],
  [/(ფანქრ|კალმ).*(ჩასადებ|დამჭერ|სადგამ|ორგან)|საკალმე/, "როცა კალამი გჭირდება, სად ეძებ პირველად?", "რა გიდევს სამუშაო მაგიდაზე ხელის გაწვდენაზე?"],
  [/(ტელეფონ|სმარტფონ|პლანშეტ).*(სადგამ|დამჭერ)/, "ვიდეოზარის დროს ტელეფონს რას აყრდნობ?", "სად უფრო გამოგადგებოდა სადგამი — სამზარეულოში თუ სამუშაო მაგიდაზე?"],
  [/საყვავილე|ქოთან|ლარნაკ|ვაზა(?: |$)/, "ფანჯრის რაფაზე დადგამდი თუ წიგნების თაროზე?", "რომელ ფერს შეუხამებდი შენს ოთახს?"],
  [/(სამკაულ|ბეჭდ|საყურ).*(სადგამ|დამჭერ|ორგან|ჩასადებ|საკიდ)/, "საღამოს სამკაულებს სად ინახავ?", "ერთი ადგილი იმ სამკაულებისთვის, რომლებსაც ხშირად ატარებ."],
  [/ყურსასმენ.*(საკიდ|სადგამ|დამჭერ)/, "მუშაობას რომ დაასრულებ, ყურსასმენებს სად დებ?", "მაგიდაზე ყურსასმენებისთვის ადგილს როგორ გამონახავდი?"],
  [/ორგანაიზერ|ორგანიზატორ/, "რომელი წვრილმანი გეკარგება ყველაზე ხშირად?", "რას დაალაგებდი აქ პირველ რიგში?"],
  [/სალფეთქ|ხელსახოც.*(ჩასადებ|დამჭერ|სადგამ)/, "რა დეტალი გაკლია გაწყობილ მაგიდაზე?", "ყოველდღიური სუფრისთვის რომელ ფერს აირჩევდი?"],
  [/საპნის (სადგამ|დამჭერ)|სასაპნ|კბილის ჯაგრის.*(დამჭერ|სადგამ)/, "რა ადგილს გამოუყოფდი ნიჟარასთან?", "რომელი ფერი მოუხდებოდა შენს აბაზანას?"],
  [/წიგნ.*(სადგამ|დამჭერ|საყრდენ)/, "რომელ წიგნებს მიუჩენდი ადგილს თაროზე?", "წიგნებს ფერების მიხედვით აწყობ თუ ავტორების?"],
];
const restricted = /ბავშვ|იარაღ|დანა|დანები|საბრძოლ|პისტოლეტ|სიგარეტ|სექს|ნარკო|სამედიც|სამკურნალ|პოკემონ|მარველ|დისნეი|ლეგო|ნაიკ|ჯორდან|ბეტმენ|ფიფა|ჰარი პოტერ|ვარსკვლავური ომ|ჰელოუინ|საშობაო|საახალწლო|ფასდაკლ|ლარი|უფასო|პრინტერ|მაგნიტურ|ელექტროსადენ|სტენლი|ფეხბურთ/;
export function suitable(c: Card, origin: string) {
  return typeof c.name_ka === "string" && /^[ა-ჰ][ა-ჰ0-9 ×.,„“()–—-]{3,75}$/u.test(c.name_ka)
    && !restricted.test(c.name_ka) && !/(\d[\s.-]*){7}/.test(c.name_ka)
    && /^[a-z0-9][a-z0-9-]{1,210}$/.test(c.slug)
    && !/pokemon|harry-potter|disney|nike|jordan|marvel|star-wars|lego|glock|gun-|vape|labubu|minecraft|hello-kitty|batman|totoro|pikachu|fifa|mario|ikea|stanley/.test(c.slug)
    && Number.isFinite(Number(c.price)) && Number(c.price)>0 && validImage(c.hero_image,origin)
    && themes.some(([pattern])=>pattern.test(c.name_ka));
}
export function rank(cards: Card[], date: string, recent: Set<string>) {
  const seed = (c: Card) => digest(date + "/" + c.product_id);
  const sorted = cards.filter(c=>!recent.has(c.product_id)).sort((a,b)=>seed(a).localeCompare(seed(b)));
  const fresh = new Set(cards.slice(0,25).map(c=>c.product_id));
  return Number(date.slice(-2))%3===0 ? sorted.sort((a,b)=>Number(fresh.has(b.product_id))-Number(fresh.has(a.product_id))) : sorted;
}
export function copyFor(card: Card, channel: Channel, date: string, creator: string) {
  const theme = themes.find(([r])=>r.test(card.name_ka));
  if (!theme) throw new Error("NO_THEME");
  const hook = (card.slug==="hooma-product-3069734"&&card.name_ka==="ოკეანის სანიშნე"?"თევზები, ვეშაპი თუ რვაფეხა? რომელ სანიშნეს ჩადებდი წიგნში, რომელსაც ახლა კითხულობ?":null) ?? theme[1 + (parseInt(digest(date+card.slug)[0],16)%2)];
  const url = "https://hooma.ge/product/"+card.slug+"?utm_source="+channel+"&utm_medium=organic_social&utm_campaign=everyday";
  const credit = creator ? "\n\nდიზაინის ავტორი — "+creator : "";
  if (channel==="facebook") return hook+"\n\n"+card.name_ka+"\nფასი და შეკვეთა 👇\n"+url+credit;
  const search = "ფასის სანახავად და შესაკვეთად მოძებნე „"+card.name_ka+"“ საიტზე hooma.ge";
  return hook+"\n\n"+search+credit+(channel==="instagram"?"\n\n#Hooma #ყოველდღიურინივთები":"");
}
export function tiktokPayload(id:string, url:string, title:string, caption:string, disable:boolean) {
  return { business_id:id, photo_images:[url], photo_cover_index:0,
    post_info:{ title,caption,privacy_level:"PUBLIC_TO_EVERYONE",disable_comment:disable,
      auto_add_music:false,is_brand_organic:true,is_branded_content:false,is_draft:false } };
}
