import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { channels, localSlot } from "@/lib/social/organic-policy";
import { campaign, choose, fingerprint, photo, recent, runCatalog, setCampaign } from "@/lib/social/organic";
import { enabled } from "@/lib/social/organic-providers";

export const dynamic="force-dynamic";
export const runtime="nodejs";
const path="/admin/automations/catalog";
const labels={instagram:"Instagram",facebook:"Facebook",tiktok:"TikTok"};
const words:Record<string,string>={
  intent:"გაგზავნა დაიწყო. გადაამოწმე შედეგი.", uncertain:"პასუხი გაურკვეველია. ხელახლა არ გაიგზავნება.",
  blocked:"შეჩერებულია",failed:"ვერ გამოქვეყნდა", processing:"პლატფორმა ამუშავებს",published:"გამოქვეყნებულია",
  on:"განრიგი ჩაირთო",off:"განრიგი შეჩერდა",error:"მოქმედება ვერ შესრულდა",preview_changed:"კატალოგი შეიცვალა. გადაამოწმე ახალი პოსტი.",
  locked_or_storage_error:"დღის ადგილი დაკავებულია ან საცავი მიუწვდომელია. გადაამოწმე ისტორია.",
  preflight:"ანგარიშის შემოწმება",catalog:"კატალოგი ან უფლებები",connection:"ავტორიზაცია",media:"ფოტოს შემოწმება",history:"ისტორია",claim:"საცავი",
};
async function owner(){
  const actor=await requirePermission("team.manage");
  if(!actor||actor.role!=="owner")redirect("/admin");
  return actor;
}
async function control(form:FormData){
  "use server";
  const actor=await owner();
  let result="error";
  try{
    const action=form.get("action");
    if(action==="on"||action==="off"){
      await setCampaign(action==="on",actor.id,form.get("photoRights")==="confirmed");
      result=action;
    }else if(action==="launch"){
      const expected=String(form.get("fingerprint"));
      if(!/^[0-9a-f]{64}$/.test(expected)||!await campaign())throw new Error("INACTIVE");
      const client=createAdminClient();
      if(!client)throw new Error("NO_ACCESS");
      const {error}=await client.from("audit_log").insert({actor_id:actor.id,action:"organic.manual",entity_type:"catalog_organic_v1",entity_id:"manual",metadata:{channel:"instagram",expected}});
      if(error)throw new Error("AUDIT");
      result=(await runCatalog({channel:"instagram",expected})).status;
    }
  }catch{result="error";}
  redirect(path+"?result="+encodeURIComponent(result));
}
const button="rounded-full bg-[#171717] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
export default async function Catalog({searchParams}:{searchParams:Promise<{result?:string}>}){
  await owner();
  const {result}=await searchParams;
  const {date}=localSlot(new Date());
  const stats:Record<string,number>={};
  let error=false,active=false,ready=false;
  let preview:{title:string;caption:string;src:string;hash:string;slug:string;collection:boolean}|undefined;
  const rows:{channel:string;state:string;entry:string;detail:string}[]=[];
  try{
    const client=createAdminClient();
    if(!client)throw new Error("DATABASE");
    active=await campaign();
    const [connections,...history]=await Promise.all([
      client.from("social_connections").select("provider,status,access_expires_at").eq("status","active"),
      ...channels.map(c=>recent(c)),
    ]);
    if(!connections.data||connections.error)throw new Error("OFFLINE");
    for(const [i,c] of channels.entries()){
      const available=connections.data.some(x=>x.provider===c&&Date.parse(x.access_expires_at)>Date.now()+600000);
      const last=history[i][0];
      const state=!available?"საჭიროა დაკავშირება":!enabled(c)?"გამოქვეყნება გამორთულია":active?"განრიგი ჩართულია":"განრიგი შეჩერებულია";
      rows.push({channel:labels[c],state,entry:last?last.date+" · "+words[last.status]+(last.status==="blocked"||last.status==="uncertain"?" · "+(words[last.stage]??last.stage):""):"ფოტოპოსტი ჯერ არ გაგზავნილა",detail:last?.name??""});
      if(c==="instagram")ready=available&&enabled(c)&&(!last||last.date!==date||last.status==="blocked");
    }
    const pick=await choose(date,"instagram",history[0],stats);
    if(pick){
      const image=await photo(pick.card.hero_image);
      preview={collection:!!pick.collection,title:pick.card.name_ka,caption:pick.caption,slug:pick.card.slug,hash:fingerprint(pick,image),src:"data:image/jpeg;base64,"+image.toString("base64")};
    }
  }catch{error=true;}
  return <main className="mx-auto max-w-5xl space-y-6 py-3 text-hooma-text">
    <Link href="/admin/automations" className="text-sm underline">← ყველა ავტომატიზაცია</Link>
    <section className="space-y-4 rounded-3xl bg-white p-5 sm:p-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">კატალოგის ფოტოპოსტები</h1>
      <p className="max-w-3xl text-sm leading-6">ყოველდღე, თბილისის დროით 19:00–22:00. თითო მზად მყოფ არხზე მაქსიმუმ ერთი პოსტი. ვირჩევთ აქტიურ პროდუქტებს დადასტურებული უფლებებით. ერთი ნივთი არ მეორდება 30 დღის განმავლობაში. სარეკლამო ხარჯი 0 ₾.</p>
      {result&&<p role="status" className="rounded-xl bg-[#F7F4EF] p-3 text-sm">{Object.hasOwn(words,result)?words[result]:"შეამოწმე არხის სტატუსი"}</p>}
      {error&&<p role="alert" className="text-amber-900">მონაცემების ან ფოტოს ჩატვირთვა ვერ მოხერხდა. განაახლე გვერდი.</p>}
      <form action={control} className="space-y-3">{!active&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" name="photoRights" value="confirmed" className="mt-1"/>ვადასტურებ, რომ დამტკიცებულ გარე პროდუქტებზე გვაქვს გაყიდვისა და ფოტოების სოციალურ ქსელებში გამოყენების უფლებები.</label>}
      <p className="text-xs leading-5 text-neutral-600">ცალკე დასტურის გარეშე ვიყენებთ Hooma-ს საკუთარ მასალას ან საჯარო დომენის ფოტოებს. თუ პროდუქტი ვერ შეირჩა, კვირაში მაქსიმუმ ერთხელ გამოჩნდება აქტიური კატეგორიის პოსტი.</p>
      <button disabled={!active&&(error||process.env.VERCEL_ENV!=="production")} className={button} name="action" value={active?"off":"on"}>{active?"განრიგის შეჩერება":"დღიური განრიგის ჩართვა"}</button></form>
    </section>
    <section aria-label="არხების მდგომარეობა" className="grid gap-3 md:grid-cols-3">{rows.map(r=><article className="min-w-0 space-y-2 rounded-3xl bg-white p-5 text-sm" key={r.channel}>
      <h2 className="text-lg font-semibold">{r.channel}</h2><p>{r.state}</p><p className="break-words text-xs leading-5 text-neutral-600">{r.entry}<br/>{r.detail}</p>
    </article>)}</section>
    {preview?<section className="grid items-center gap-5 rounded-3xl bg-white p-5 sm:grid-cols-2 sm:p-8">
      <Image unoptimized className="aspect-square w-full rounded-2xl object-contain" src={preview.src} width={480} height={480} alt={preview.title}/>
      <div className="min-w-0 space-y-4"><h2 className="text-lg font-semibold">Instagram · {date}</h2>
      <p className="whitespace-pre-line break-words text-sm leading-6">{preview.caption}</p>
      <Link className="inline-block text-sm underline" href={(preview.collection?"/shop/":"/product/")+preview.slug}>{preview.collection?"კატეგორიის ნახვა":"პროდუქტის ნახვა"}</Link>
      {active&&ready&&<form action={control}><input name="fingerprint" value={preview.hash} type="hidden"/><button className={button} name="action" value="launch">დღევანდელი პოსტის ახლა გამოქვეყნება Instagram-ზე</button></form>}
      </div>
    </section>:!error?<p>შესაფერისი ნივთი დღეს ვერ მოიძებნა. შეუმოწმებელი პოსტი არ გამოქვეყნდება.</p>:null}
    {!preview&&<p className="break-words text-xs text-neutral-600">{Object.entries(stats).map(([key,count])=>key+" "+count).join(" · ")}</p>}
  </main>;
}
