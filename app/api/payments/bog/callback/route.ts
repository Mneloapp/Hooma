import { after, NextResponse } from "next/server";
import { sha256Hex, verifyBogCallbackSignature } from "@/lib/payments/bog-core";
import { getBogCallbackPublicKey } from "@/lib/payments/bog";
import {
  normalizeCallback, processVerifiedCallback, rememberVerifiedCallback,
} from "@/lib/payments/bog-recovery";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CALLBACK_BYTES = 256 * 1024;
export const maxDuration = 60;
const json = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;

async function readBoundedBody(request: Request): Promise<Buffer | null> {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_CALLBACK_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CALLBACK_BYTES) {
    return json({ received: false }, 413);
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) return json({ received: false }, 413);
  if (!rawBody.length) return json({ received: false }, 400);

  const signature = request.headers.get("Callback-Signature");
  if (!signature || !verifyBogCallbackSignature(rawBody, signature, getBogCallbackPublicKey())) {
    console.warn("BOG_CALLBACK_SIGNATURE_REJECTED", { present: Boolean(signature) });
    return json({ received: false }, 401);
  }

  let callback: Record<string, unknown>;
  try {
    callback = JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
  } catch {
    return json({ received: false }, 400);
  }

  if (!asRecord(callback)) return json({ received: false }, 400);
  const callbackBody = asRecord(callback.body);
  if (callback.event !== "order_payment" || !callbackBody) return json({ received: false }, 400);
  const verified = normalizeCallback(callbackBody, callback.zoned_request_time, sha256Hex(rawBody));
  if (!verified) return json({ received: false }, 400);

  const admin = createAdminClient();
  if (!admin) return json({ received: false }, 503);

  // Preserve the signed event before contacting the separate receipts API.
  // A queue outage does not block the original synchronous payment path.
  await rememberVerifiedCallback(admin, verified);
  const status = await processVerifiedCallback(admin, verified, task => after(task));
  return json({ received: status === 200 }, status);
}
