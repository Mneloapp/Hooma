import test from "node:test";
import assert from "node:assert/strict";
import { copyFor, publicCredit, localSlot, photoKey, rank, sign, suitable, tiktokPayload, validSignature, validImage } from "./organic-policy";
import { isApprovedSource } from "../storefront-source";

const origin="https://example.supabase.co";
const card={name_ka:"ოკეანის სანიშნე",price:"4.5",hero_image:"https://makerworld.bblmw.com/makerworld/model/abc/image.jpg",slug:"hooma-product-123",category_slug:"art",product_id:"p1"};
const date="2026-12-29";
test("Tbilisi evening and midnight",()=>{
  for(const [hour,due] of [[14,false],[15,true],[17,true],[18,false]] as const){
    assert.equal(localSlot(new Date(Date.UTC(2026,11,29,hour))).due,due);
  }
  assert.equal(localSlot(new Date("2026-12-29T20:00Z")).date,"2026-12-30");
});
test("restricted media and copy never qualify",()=>{
  assert(suitable(card,origin));
  for(const name_ka of ["პოკემონის სანიშნე","სანიშნე\n@spam","სანიშნე 599000000","ფასდაკლება სანიშნე","სანიშნე https://bad"])assert(!suitable({...card,name_ka},origin));
  for(const raw of ["http://127.0.0.1",origin+"/storage/v1/object/public/wrong/1","https://user@makerworld.bblmw.com/makerworld/x","https://makerworld.bblmw.com.bad.org/makerworld/x"])assert(!validImage(raw,origin));
  assert(!suitable({...card,price:"0"},origin));
  assert(!suitable({...card,slug:"../cart"},origin));
});
test("commercial and media permission both required",()=>{
  const src={platform:"makerworld",commercial_use_allowed:true,media_use_allowed:true,license_status:"verified",verified_at:date,source_url:"https://makerworld.com/en/models/123"};
  assert(isApprovedSource(src));
  for(const patch of [{verified_at:null},{media_use_allowed:false},{commercial_use_allowed:false},{license_status:"pending"}])assert(!isApprovedSource({...src,...patch}));
});
test("stable selection removes recent products and preserves channel boundaries",()=>{
  const next={...card,product_id:"p2"};
  assert.deepEqual(rank([card,next],date,new Set(["p1"])),[next]);
  assert.notEqual(photoKey("facebook",date),photoKey("instagram",date));
  assert.throws(()=>photoKey("instagram","../"));
  assert.match(copyFor(card,"facebook",date,"Artist"),/hooma.ge\/product\/hooma-product-123\?utm_source=facebook/);
  assert.match(copyFor(card,"instagram",date,"Artist"),/დიზაინის ავტორი — Artist/);
  const p=tiktokPayload("id","https://hooma.ge/1.jpg","title","copy",true);
  assert.equal(p.post_info.auto_add_music,false);
  assert(p.post_info.is_brand_organic&&!p.post_info.is_branded_content&&p.post_info.disable_comment);
});
test("short-lived media cannot authorize commands",()=>{
  const old=process.env.CRON_SECRET;
  try{
    process.env.CRON_SECRET="unit test only";
    const sig=sign("photo","payload");
    assert(validSignature(sign("photo","payload"),sig));
    assert(!validSignature(sign("command","payload"),sig));
    assert(!validSignature(sign("photo","different"),sig));
    assert(!validSignature(sig,"x"));
  }finally{if(old===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=old;}
});

test("an optional CC0 byline does not override rights or permit injection",()=>{
  const src={platform:"makerworld",creator_name:null,license_name:"CC0 / Public Domain",license_url:null};
  assert.equal(publicCredit(src),"");
  assert.equal(publicCredit({...src,creator_name:"MakerWorld"}),"");
  assert.equal(publicCredit({...src,creator_name:"Artist 5"}),"Artist 5");
  assert.equal(publicCredit({...src,creator_name:"bad.xyz"}),"");
  assert.equal(publicCredit({...src,license_name:null}),null);
  assert.equal(publicCredit({...src,license_name:"CC BY",creator_name:"Artist"}),null);
  assert.equal(publicCredit({...src,license_url:"https://creativecommons.org/licenses/by/4.0/"}),null);
  assert.equal(publicCredit({...src,license_name:"Non-commercial"}),null);
  assert.equal(publicCredit({...src,license_name:"Written permission"}),"");
});
