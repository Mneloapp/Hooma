import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { facebookPublishingEnabled, instagramApiNetworkEnabled, instagramPublishingEnabled, providerConfig, tiktokAppReviewApproved, tiktokOrganicPublishingEnabled, FACEBOOK_CANONICAL_PAGE_ID } from "./config";
import { loadInstagramPublishingConnection, loadTikTokPublishingConnection, loadFacebookPublishingConnection } from "./connections";
import { instagramPublishActivation, instagramReadActivation } from "./instagram-activation";
import { getInstagramIdentity } from "./providers/instagram-login";
import { InstagramReelsReadClient } from "./providers/instagram-reels-read";
import { getFacebookPageIdentity } from "./providers/facebook-oauth";
import { tiktokOrganicActivation } from "./tiktok-activation";
import { TikTokBusinessOrganicClient } from "./providers/tiktok-business-organic";
import { TIKTOK_MEDIA_PROXY_PREFIX } from "./tiktok-media-delivery";
import { type Channel, tiktokPayload } from "./organic-policy";

export function enabled(channel: Channel) {
  if (process.env.VERCEL_ENV !== "production" || process.env.HOOMA_CATALOG_PAUSED === "1") return false;
  if (channel === "instagram") return instagramPublishingEnabled() && instagramApiNetworkEnabled();
  if (channel === "facebook") return facebookPublishingEnabled();
  return tiktokAppReviewApproved() && tiktokOrganicPublishingEnabled();
}

async function send(url: string, headers: Record<string,string>, body?: URLSearchParams|string) {
  const res = await fetch(url, {
    method:body?"POST":"GET", headers, body, redirect:"error", cache:"no-store",signal:AbortSignal.timeout(9000),
  });
  if(!res.ok) {
    const code=(await res.json().catch(()=>null))?.error?.code;
    throw new Error("PROVIDER_"+res.status+(Number.isSafeInteger(code)&&code>=0?"_"+code:""));
  }
  const json = await res.json();
  if(!json || json.error) throw new Error("REJECTED");
  return json;
}
function providerId(id: unknown) {
  if (typeof id !== "string" || !/^[1-9]\d{1,65}$/.test(id)) throw new Error("RECEIPT");
  return id;
}
export type Result = {status:"published"|"processing"|"failed"; remote:string};
type Adapter = {
  sendPhoto:(url:string,check:()=>Promise<void>)=>Promise<Result>;
};

async function ttClient(){
  const c = await loadTikTokPublishingConnection();
  const client = new TikTokBusinessOrganicClient({activation:tiktokOrganicActivation(c),networkEnabled:true,publishingEnabled:true});
  if (!client.connectionStatus().publishingEnabled) throw new Error("DISABLED");
  return {client,c};
}
export async function pollPhoto(remote:string):Promise<Result> {
  if(!enabled("tiktok")) throw new Error("DISABLED");
  const {client,c}=await ttClient();
  const r=await client.fetchPublishStatus({accountId:c.externalAccountId,publishId:remote},c.accessToken);
  if(r.status==="PUBLISHED")return {status:"published",remote:r.providerPostId};
  return {status:r.status==="PROCESSING_REMOTE"?"processing":"failed",remote};
}

export async function prepareNetwork(channel:Channel, title:string, caption:string):Promise<Adapter>{
  if(!enabled(channel)) throw new Error("DISABLED");
  if(channel==="tiktok"){
    const {client,c}=await ttClient();
    const accountId=c.externalAccountId;
    const [settings,property]=await Promise.all([
      client.fetchVideoSettings({accountId},c.accessToken),
      client.fetchUrlPropertyStatus({mediaBaseUrl:TIKTOK_MEDIA_PROXY_PREFIX}),
    ]);
    if(!settings.publicPostingAvailable||property.status!=="VERIFIED")throw new Error("POSTING_UNAVAILABLE");
    return {async sendPhoto(url,check){
      await check();
      const r=await send("https://business-api.tiktok.com/open_api/v1.3/business/photo/publish/",
        {"Access-Token":c.accessToken,"Content-Type":"application/json"},
        JSON.stringify(tiktokPayload(accountId,url,title,caption,settings.commentDisabled)));
      if(r.code!==0||typeof r.data?.share_id!=="string"||!/^[-a-zA-Z0-9._~:]{2,256}$/.test(r.data.share_id))throw new Error("RECEIPT");
      return {status:"processing",remote:r.data.share_id};
    }};
  }
  if(channel==="facebook"){
    const c=await loadFacebookPublishingConnection();
    const identity=await getFacebookPageIdentity(c.accessToken);
    if(identity.accountId!==FACEBOOK_CANONICAL_PAGE_ID || identity.accountId!==c.externalAccountId)throw new Error("IDENTITY");
    const target="https://graph.facebook.com/"+providerConfig("facebook").graphApiVersion+"/"+identity.accountId+"/photos";
    return {async sendPhoto(url,check){
      await check();
      const r=await send(target,{Authorization:"Bearer "+c.accessToken},new URLSearchParams({url,message:caption,published:"true"}));
      return {status:"published",remote:providerId(r.id)};
    }};
  }
  const c=await loadInstagramPublishingConnection();
  const accountId=providerId(c.externalAccountId);
  const access=c.accessToken;
  const act=instagramPublishActivation(c);
  const reader=new InstagramReelsReadClient({activation:instagramReadActivation(c),networkEnabled:true});
  const base="https://graph.instagram.com/"+act.apiVersion+"/"+accountId;
  const headers={Authorization:"Bearer "+access};
  const [identity,quota,feed]=await Promise.all([
    getInstagramIdentity(access,{accountId}),reader.fetchContentPublishingLimit({accountId},access),
    send(base+"/media?fields=id,caption,timestamp&limit=50",headers),
  ]);
  if(identity.username!=="hooma.ge" || quota.status!=="AVAILABLE" || !Array.isArray(feed.data))throw new Error("PREFLIGHT");
  for(const p of feed.data){
    if(Date.parse(p.timestamp)<Date.now()-30*86400000)continue;
    if(typeof p.caption==="string" && (p.caption===caption||p.caption.includes("„"+title+"“")))throw new Error("DUPLICATE");
  }
  return {async sendPhoto(url,check){
    await check();
    const creation=await send(base+"/media",headers,new URLSearchParams({image_url:url,caption}));
    const containerId=providerId(creation.id);
    for(let n=0;n<5;n++){
      if(n)await delay(2000);
      const r=await reader.fetchContainerStatus({accountId,containerId},access);
      if(r.status==="PROCESSING") continue;
      if(r.status!=="READY")throw new Error("CONTAINER");
      await check();
      const published=await send(base+"/media_publish",headers,new URLSearchParams({creation_id:containerId}));
      return {status:"published",remote:providerId(published.id)};
    }
    throw new Error("CONTAINER_TIMEOUT");
  }};
}
