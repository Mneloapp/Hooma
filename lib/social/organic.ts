import "server-only";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseUrl } from "@/lib/supabase/config";
import { isApprovedSource } from "@/lib/storefront-source";
import { reviewMatches, collections, collectionCopy, editorialDates, publicCredit, channels, copyFor, digest, localSlot, photoKey, rank, sign, suitable, validImage, validSignature, type Card, type Channel } from "./organic-policy";
import { enabled, prepareNetwork, pollPhoto, type Result } from "./organic-providers";
import { SOCIAL_STAGING_BUCKET } from "./staging";
import { TIKTOK_MEDIA_PROXY_PREFIX } from "./tiktok-media-delivery";

const entity = "catalog_organic_v1";
const columns = "product_id,slug,name_ka,category_slug,hero_image,price";
const dayMs = 86400000;
function db() {
  const client=createAdminClient();
  if (!client) throw new Error("NO_DATABASE");
  return client;
}
function bucket(){return db().storage.from(SOCIAL_STAGING_BUCKET);}
type Event = {
  date:string; channel:Channel; status:"intent"|"uncertain"|"failed"|"processing"|"published"|"blocked";
  product:string; name:string; hash:string; remote:string; stage:string;
};
function recordSignature(e:Event){
  return sign("event", JSON.stringify([e.date,e.channel,e.status,e.product,e.name,e.hash,e.remote,e.stage]));
}
async function log(e:Event) {
  const {error}=await db().from("audit_log").insert({entity_type:entity,entity_id:e.channel,action:"organic."+e.status,metadata:{...e,mac:recordSignature(e)}});
  if(error)throw new Error("AUDIT");
}
export async function recent(channel:Channel):Promise<Event[]> {
  const {data,error}=await db().from("audit_log").select("metadata").eq("entity_type",entity).eq("entity_id",channel)
    .gte("created_at",new Date(Date.now()-31*dayMs).toISOString()).order("id",{ascending:false}).limit(450);
  if(error||!data)throw new Error("HISTORY");
  return data.map(r=>r.metadata).filter(e=>e&&e.channel===channel&&validSignature(recordSignature(e),e.mac));
}
export async function setCampaign(active:boolean,actor:string,externalPhotos=false){
  if(process.env.VERCEL_ENV!=="production")throw new Error("NOT_PRODUCTION");
  const payload=JSON.stringify({actor,active,externalPhotos:active&&externalPhotos,at:Date.now()});
  const {error}=await db().from("audit_log").insert({actor_id:actor,entity_type:entity,entity_id:"campaign",action:active?"organic.start":"organic.pause",metadata:{payload,mac:sign("command",payload)}});
  if(error)throw new Error("AUDIT");
}
export async function campaign(requirePhotoConsent=false) {
  const {data,error}=await db().from("audit_log").select("actor_id,metadata").eq("entity_type",entity)
    .eq("entity_id","campaign").order("id",{ascending:false}).limit(1).maybeSingle();
  if(error)throw new Error("AUDIT");
  if(!data)return false;
  const {payload,mac}=data.metadata;
  if(typeof payload!=="string"||!validSignature(sign("command",payload),mac))return false;
  const p=JSON.parse(payload);
  return p.actor===data.actor_id && p.active===true && (!requirePhotoConsent||p.externalPhotos===true);
}
type Pick = {card:Card; creator:string; caption:string; collection?:boolean; external?:boolean};
type Stats=Record<string,number>;
async function eligible(card:Card, channel:Channel,date:string,stats?:Stats,consent=false):Promise<Pick|null>{
  function reject(reason:string){
    if(stats)stats[reason]=(stats[reason]||0)+1;
    return null;
  }
  const client=db();
  const id=card.product_id;
  const [product,source,variant,visible,review]=await Promise.all([
    client.from("products").select("id,slug,hooma_name,name_ka,hero_image,base_price,sale_price").eq("id",id).eq("status","active")
      .eq("production_status","approved").not("catalog_audit_applied_at","is",null).maybeSingle(),
    client.from("product_sources").select("id,verified_by,platform,creator_name,license_name,license_url,license_status,verified_at,source_url,commercial_use_allowed,media_use_allowed")
      .eq("product_id",id).limit(2),
    client.from("product_variants").select("price").eq("product_id",id).eq("is_active",true),
    client.from("storefront_product_cards").select(columns).eq("product_id",id).maybeSingle(),
    consent?client.from("catalog_publication_reviews").select("reviewed_by,reviewed_at,publication_authority_confirmed,source_snapshot").eq("product_id",id).maybeSingle():null,
  ]);
  if([product,source,variant,visible].some(q=>q.error))throw new Error("CATALOG");
  const row=product.data, s=source.data?.[0], v=visible.data;
  if(!row || !v)return reject("active");
  if(source.data?.length!==1 || !s || !isApprovedSource(s))return reject("source");
  if(!suitable(v,supabaseUrl) || v.slug!==card.slug || v.name_ka!==card.name_ka || v.hero_image!==card.hero_image
    || (row.name_ka||row.hooma_name)!==v.name_ka || row.hero_image!==v.hero_image || row.slug!==v.slug)return reject("match");
  if(!variant.data?.some(x=>Number(x.price??row.sale_price??row.base_price)>0))return reject("variant");
  const authorized=consent&&reviewMatches(s,review?.data??null);
  const creator=publicCredit(s,authorized);
  if(s.platform!=="hooma"&&!authorized&&!/cc[ -]?0\b|public[ -]?domain|zero\/1\.0/i.test([s.license_name,s.license_url].join(" ")))return reject("consent");
  if(creator===null)return reject("credit");
  return {card,creator,external:authorized,caption:copyFor(card,channel,date,creator)};
}
async function collection(slug:string,channel:Channel):Promise<Pick|null>{
  const item=collections.find(c=>c[0]===slug);
  if(!item)return null;
  // Only use an existing Hooma campaign visual and a category that still has purchasable products.
  const {data,error}=await db().from("storefront_product_cards").select(columns)
    .eq("category_slug",slug).gt("price",0).limit(1).maybeSingle();
  if(error)throw new Error("CATALOG");
  if(!data)return null;
  return {card:{...data,slug,product_id:"collection-"+slug,name_ka:item[1],hero_image:"collection/"+slug},
    collection:true,creator:"",caption:collectionCopy(slug,channel)};
}
// Storefront sales_count counts paid, non-test, non-cancelled units, not ad conversions.
// Keep order identities outside this worker and preserve rotating tie-breaks.
function buyerDemand(rows:ReadonlyArray<{product_id:string;category_slug:string;sales_count:number}>){
  const products=new Map<string,number>();
  const categories=new Map<string,number>();
  for(const row of rows){
    const units=Number(row.sales_count);
    if(!Number.isSafeInteger(units)||units<1||products.has(row.product_id))continue;
    products.set(row.product_id,units);
    categories.set(row.category_slug,(categories.get(row.category_slug)??0)+units);
  }
  return {products,categories};
}

function scheduledCollections(channel:Channel,date:string){
  const seen=new Set<string>();
  if(channel!=="facebook")return seen;
  // These three posts were scheduled in Meta Planner outside the worker's ledger.
  for(const [posted,slug] of [["2026-12-29","household"],["2026-12-30","hobbies-diy"],["2026-12-31","art"]]){
    const age=Date.parse(date)-Date.parse(posted);
    if(age>=0&&age<=30*dayMs)seen.add(slug);
  }
  return seen;
}

export async function choose(date:string,channel:Channel,events:Event[],stats:Stats={}){
  const client=db();
  const words=["სანიშნე","გასაღებ","კაბელ","სადენ","საკალმე","ფანქრ","სამკაულ","ყურსასმენ","ქოთან","ლარნაკ","საყვავილე","სადგამ","დამჭერ","ორგანაიზერ","სასაპნ","სალფეთქ","ვაზა"];
  const [catalog,featured,legacy,bestsellers]=await Promise.all([
    client.from("storefront_product_cards").select(columns).or(words.map(w=>"name_ka.ilike.*"+w+"*").join(","))
      .gt("price",0).order("storefront_published_at",{ascending:false}).order("product_id").limit(250),
    client.from("storefront_product_cards").select(columns).in("slug",Object.values(editorialDates)),
    client.from("social_publish_jobs").select("product_id,state,scheduled_at").eq("provider",channel)
      .gte("scheduled_at",new Date(Date.now()-30*dayMs).toISOString()).neq("state","cancelled").limit(200),
    client.from("storefront_product_cards").select("product_id,slug,name_ka,category_slug,hero_image,price,sales_count")
      .gt("sales_count",0).gt("price",0).order("sales_count",{ascending:false})
      .order("popularity_score",{ascending:false}).order("product_id").limit(80),
  ]);
  if(catalog.error||legacy.error||featured.error) throw new Error("CATALOG");
  if(legacy.data.some(j=>localSlot(new Date(j.scheduled_at)).date===date)
    || (channel==="facebook" && ["2026-12-29","2026-12-30","2026-12-31"].includes(date))){stats.reserved=1;return null;}
  const omitted=new Set<string>([...events.filter(e=>e.status!=="blocked"&&e.date!==date).map(e=>e.product),...legacy.data.map(j=>j.product_id)]);
  const sold=bestsellers.error?[]:bestsellers.data??[];
  const demand=buyerDemand(sold);
  const cards=Array.from(new Map([...catalog.data,...featured.data,...sold].map(c=>[c.product_id,c])).values());
  stats.cards=cards.length;
  stats.images=cards.filter(c=>validImage(c.hero_image,supabaseUrl)).length;
  const candidates=rank(cards.filter(c=>suitable(c,supabaseUrl)),date,omitted);
  stats.candidates=candidates.length;
  // On every third day retain the existing new-product rotation.
  if(Number(date.slice(-2))%3!==0){
    candidates.sort((a,b)=>(demand.products.get(b.product_id)??0)-(demand.products.get(a.product_id)??0));
  }
  const priority=editorialDates[date];
  if(priority)candidates.sort((a,b)=>Number(b.slug===priority)-Number(a.slug===priority));
  const consent=await campaign(true);
  // Skip repeated queries for products with no commercial/social grant.
  const shortlist=candidates.slice(0,100);
  const {data:sources,error:sourceError}=await client.from("product_sources").select("product_id,platform,license_name,license_url")
    .in("product_id",shortlist.length?shortlist.map(c=>c.product_id):["00000000-0000-0000-0000-000000000000"]);
  if(sourceError||!sources)throw new Error("CATALOG");
  const rights=new Set(sources.filter(s=>consent||s.platform==="hooma"||/cc[ -]?0\b|public[ -]?domain|zero\/1\.0/i.test([s.license_name,s.license_url].join(" "))).map(s=>s.product_id));
  const permitted=shortlist.filter(c=>rights.has(c.product_id));
  stats.review=permitted.length;
  for(let i=0;i<Math.min(permitted.length,16);i+=4){
    const results=await Promise.all(permitted.slice(i,i+4).map(c=>eligible(c,channel,date,stats,consent)));
    const choice=results.find(x=>x!==null);
    if(choice)return choice;
  }
  // Keep collection posts at least a week apart and never repeat a collection within the lookback.
  const last=events.find(e=>e.status!=="blocked"&&e.product.startsWith("collection-"));
  if(last&&last.date!==date&&Date.parse(date)-Date.parse(last.date)<7*dayMs)return null;
  const ordered=collections.map((_,i)=>collections[(i+Math.floor(Date.parse(date)/(7*dayMs)))%collections.length]);
  ordered.sort((a,b)=>(demand.categories.get(b[0])??0)-(demand.categories.get(a[0])??0));
  const planned=scheduledCollections(channel,date);
  if(date==="2026-12-29")ordered.sort((a,b)=>Number(b[0]==="household")-Number(a[0]==="household"));
  for(const [slug] of ordered){
    if(!planned.has(slug)&&!omitted.has("collection-"+slug)){
      const result=await collection(slug,channel);
      if(result)return result;
    }
  }
  return null;
}
export async function photo(raw:string) {
  const local=collections.find(([slug])=>raw==="collection/"+slug);
  if(local){
    const file=await readFile(join(process.cwd(),"public","homepage",local[0]+"-category-hero.webp"));
    return sharp(file).resize(1080,1080,{fit:"cover",position:"east"}).jpeg({quality:92,mozjpeg:true}).toBuffer();
  }
  if(!validImage(raw,supabaseUrl))throw new Error("HOST");
  const u=new URL(raw);
  if(u.hostname==="makerworld.bblmw.com")u.search="?x-oss-process=image/resize,w_1400/format,webp";
  const res=await fetch(u,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(9000)});
  if(!res.ok||!res.body||!/^image\/(jpeg|png|webp)(;|$)/i.test(res.headers.get("content-type")||""))throw new Error("IMAGE");
  const stream=res.body.getReader();
  const parts:Uint8Array[]=[];
  let size=0;
  while(true){
    const {value,done}=await stream.read();
    if(done)break;
    size+=value.length;
    if(size>10000000){await stream.cancel();throw new Error("SIZE");}
    parts.push(value);
  }
  const img=sharp(Buffer.concat(parts),{limitInputPixels:30000000,failOn:"warning"});
  const m=await img.metadata();
  if(!m.width||!m.height||Math.min(m.width,m.height)<400||!["jpeg","png","webp"].includes(m.format)|| (m.pages??1)>1)throw new Error("IMAGE_QUALITY");
  const bytes=await img.rotate().resize(1080,1080,{fit:"contain",background:"#F7F4EF"}).flatten({background:"#F7F4EF"}).jpeg({quality:90,mozjpeg:true}).toBuffer();
  if(bytes.length>1500000)throw new Error("SIZE");
  return bytes;
}
export function fingerprint(choice:Pick,bytes:Buffer) {
  return digest(JSON.stringify([choice.card.product_id,choice.card.slug,choice.caption,digest(bytes)]));
}
export function mediaUrl(channel:Channel,date:string,bytes:Buffer){
  const asset=[channel,date,Date.now()+3600000,digest(bytes)].join("_");
  return TIKTOK_MEDIA_PROXY_PREFIX+"catalog/"+asset+"_"+sign("photo",asset)+".jpg";
}
export async function servePhoto(file:string) {
  const match=/^((instagram|facebook|tiktok)_(\d{4}-\d\d-\d\d)_(\d{13})_([a-f0-9]{64}))_([a-f0-9]{64})\.jpg$/.exec(file);
  if(!match||+match[4]<Date.now()||+match[4]>Date.now()+3600000||!validSignature(sign("photo",match[1]),match[6]))return null;
  const {data,error}=await bucket().download(photoKey(match[2] as Channel,match[3]));
  if(error||!data||data.size>1500000)return null;
  const bytes=Buffer.from(await data.arrayBuffer());
  return digest(bytes)===match[5]?bytes:null;
}
async function publish(channel:Channel,date:string,expected?:string) {
  if(!enabled(channel))return "disabled";
  let stage="history",claimed=false;
  let event:Event={channel,date,status:"blocked",product:"",name:"",hash:"",remote:"",stage};
  try {
    const history=await recent(channel);
    const latest=history.find(e=>e.date===date&&e.status!=="blocked");
    if(latest?.status==="processing" && channel==="tiktok"){
      const r=await pollPhoto(latest.remote).catch(()=>null);
      if(!r)return "pending_check";
      if(r.status!=="processing")await log({...latest,...r,stage:"receipt"});
      return r.status;
    }
    if(latest)return latest.status;
    // Removing only expired objects owned by this worker keeps the private bucket bounded.
    const oldDate=localSlot(new Date(Date.now()-7*dayMs)).date;
    if(history.some(e=>e.date===oldDate&&e.status==="intent"))await bucket().remove([photoKey(channel,oldDate)]);
    stage="connection";
    const {data,error}=await db().from("social_connections").select("status,access_expires_at").eq("provider",channel).eq("status","active").maybeSingle();
    if(error||!data||!(Date.parse(data.access_expires_at)>Date.now()+600000))throw new Error("OFFLINE");
    stage="catalog";
    const pick=await choose(date,channel,history);
    if(!pick)throw new Error("NO_PRODUCT");
    event={...event,product:pick.card.product_id,name:pick.card.name_ka};
    stage="media";
    const bytes=await photo(pick.card.hero_image);
    const hash=fingerprint(pick,bytes);
    if(expected&&hash!==expected)return "preview_changed";
    event.hash=hash;
    stage="preflight";
    const adapter=await prepareNetwork(channel,event.name,pick.caption);
    const verify=async()=>{
      const fresh=pick.collection?await collection(pick.card.slug,channel):await eligible(pick.card,channel,date,undefined,await campaign(true));
      if(!fresh||(pick.external&&!fresh.external)||fingerprint(fresh,bytes)!==hash||!enabled(channel)||!(await campaign())||localSlot(new Date()).date!==date)throw new Error("REVOKED");
    };
    await verify();
    stage="claim";
    // One immutable object per local day and channel. Every competing request must lose this insert.
    const key=photoKey(channel,date);
    const claim=await bucket().upload(key,bytes,{upsert:false,contentType:"image/jpeg",cacheControl:"0"});
    if(claim.error||!claim.data){
      if((await recent(channel)).some(e=>e.date===date&&e.status!=="blocked"))return "already_claimed";
      return "locked_or_storage_error";
    }
    claimed=true;
    stage="intent";
    await log({...event,status:"intent",stage});
    stage="provider";
    const result:Result=await adapter.sendPhoto(mediaUrl(channel,date,bytes),verify);
    stage="receipt";
    await log({...event,...result,stage});
    return result.status;
  }catch(error){
    if(error instanceof Error && /^(PROVIDER_\d{3}(_\d{1,10})?|DUPLICATE|PREFLIGHT|CONTAINER(_TIMEOUT)?|RECEIPT|INSTAGRAM_CONNECTION_(INVALID|UNAVAILABLE)|INSTAGRAM_ACTIVATION_RECEIPT_MISSING:[A-Z_]+)$/.test(error.message))stage+="/"+error.message;
    const status=claimed?"uncertain":"blocked";
    try {await log({...event,stage,status});} catch {return "audit_error";}
    return status+"_"+stage;
  }
}
export async function runCatalog(options?:{channel:Channel;expected:string}) {
  const {due,date}=localSlot(new Date());
  if(!options&&!due)return {status:"outside_window"};
  try{
    if(!await campaign())return {status:"paused"};
    if(options)return {status:await publish(options.channel,date,options.expected)};
    const results=await Promise.all(channels.map(async channel=>[channel,await publish(channel,date)]));
    return {status:"checked",channels:Object.fromEntries(results)};
  }catch{return {status:"unavailable"};}
}
