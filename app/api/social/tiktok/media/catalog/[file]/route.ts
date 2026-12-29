import { servePhoto } from "@/lib/social/organic";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(_req:Request,{params}:{params:Promise<{file:string}>}){
  try{
    const bytes=await servePhoto((await params).file);
    if(bytes)return new Response(new Uint8Array(bytes),{headers:{
      "Content-Type":"image/jpeg","Content-Length":String(bytes.length),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex",
    }});
  }catch{}
  return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
}
