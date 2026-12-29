"use server";

import { priorDeliveryReference } from "@/lib/payments/prior-delivery";
import { replayedOrderIds } from "./replay-guard";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/supabase/server";
import { uuidPattern, workflowErrorMessage } from "@/lib/production/manual-workflow";
import {
  BOG_CALLBACK_PUBLIC_KEY,
  minorToAmount,
  parseBogPaymentDetails,
  sanitizeBogPaymentDetails,
} from "@/lib/payments/bog-core";
import { BogPaymentError, getBogCallbackPublicKey, getBogPaymentDetails, getBogReturnUrls, getBogHoomaPlusReturnUrls } from "@/lib/payments/bog";

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

export type KanbanMoveInput = {
  orderId: string;
  targetStatus: "production_queued" | "ready_for_delivery" | "out_for_delivery" | "delivered";
  operationKey: string;
  unfulfilledTracking?: string;
  courierName?: string;
  courierReference?: string;
};

export type KanbanMoveResult = { ok: boolean; message: string };

function refreshOrderWorkflow() {
  revalidatePath("/admin/orders");
  revalidatePath("/admin/production");
  revalidatePath("/account/orders");
}

const amountOrNull = (minor: number | null) =>
  minor === null ? null : minorToAmount(minor);

export async function reconcileBogPaymentAction(input: {
  orderId: string;
  operationKey: string;
}): Promise<KanbanMoveResult> {
  const profile = await requirePermission("orders.manage");
  if (!profile) return { ok: false, message: "ამ მოქმედებისთვის შეკვეთების მართვის უფლებაა საჭირო." };
  if (!uuidPattern.test(input.orderId) || !uuidPattern.test(input.operationKey)) {
    return { ok: false, message: "შეკვეთის ან ოპერაციის მონაცემები არასწორია." };
  }

  const admin = createAdminClient() as any;
  if (!admin) return { ok: false, message: "Supabase-ის server კავშირი ჯერ არ არის გამართული." };

  const { data: order } = await admin
    .from("orders")
    .select("id,payment_status,test_mode")
    .eq("id", input.orderId)
    .maybeSingle();
  if (!order || order.test_mode) return { ok: false, message: "რეალური შეკვეთა ვერ მოიძებნა." };
  if (order.payment_status === "refunded") {
    return { ok: true, message: "თანხის დაბრუნების საბოლოო სტატუსი უკვე დაფიქსირებულია." };
  }

  const { data: attempt } = await admin
    .from("payment_attempts")
    .select("id,provider_payment_id")
    .eq("order_id", input.orderId)
    .eq("provider", "bog")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!attempt?.id || !attempt.provider_payment_id) {
    return {
      ok: false,
      message: "BOG payment ID ჯერ არ არის მიღებული. ხელახლა გადახდა არ დაიწყო; დაელოდე callback-ს ან დაუკავშირდი BOG მხარდაჭერას.",
    };
  }

  try {
    const receipt = await getBogPaymentDetails(attempt.provider_payment_id);
    const details = parseBogPaymentDetails(receipt);
    if (
      !details
      || details.orderId !== attempt.provider_payment_id
      || details.externalOrderId !== attempt.id
    ) {
      return { ok: false, message: "BOG receipt-ის იდენტიფიკატორები შეკვეთას არ ემთხვევა. საჭიროა უსაფრთხოების შემოწმება." };
    }

    const { data, error } = await admin.rpc("record_bog_reconciliation_review_v1", {
      actor_profile_id: profile.id,
      operation_key: input.operationKey,
      requested_attempt_id: attempt.id,
      requested_provider_payment_id: details.orderId,
      requested_provider_status: details.status,
      requested_capture: details.capture,
      requested_currency: details.currency,
      requested_request_amount: amountOrNull(details.requestAmountMinor),
      requested_transfer_amount: amountOrNull(details.transferAmountMinor),
      requested_refund_amount: amountOrNull(details.refundAmountMinor),
      requested_payment_method: details.paymentMethod,
      requested_payment_option: details.paymentOption,
      requested_transaction_id: details.transactionId,
      requested_has_split: details.hasSplit,
      requested_safe_payload: sanitizeBogPaymentDetails(details),
    });
    if (error) {
      console.error("BOG_ADMIN_RECONCILIATION_FAILED", { code: error.code ?? null });
      return { ok: false, message: "BOG receipt-ის უსაფრთხო დამუშავება ვერ დასრულდა." };
    }

    refreshOrderWorkflow();
    const result = data && typeof data === "object" ? data as Record<string, unknown> : {};
    if (result.requires_review === true) {
      if (result.hold_active === false) {
        return {
          ok: true,
          message: "ეს receipt შემოწმება უკვე დამუშავებული იყო და შეკვეთის სტატუსი მას შემდეგ შეიცვალა. გვერდი განახლდა — იხელმძღვანელე მიმდინარე სტატუსით.",
        };
      }
      return {
        ok: true,
        message: `BOG სტატუსია „${details.status}“, შეკვეთა კვლავ შესამოწმებელია. ხელახლა ნუ გადაახდევინებ. მფლობელმა შეადაროს ქვითარი და ხელმოწერილი შეტყობინებების ისტორია.`,
      };
    }
    return {
      ok: true,
      message: `BOG receipt შემოწმდა: სტატუსია „${details.status}“. გადახდის მიმდინარე სტატუსი შეკვეთის ბარათზეა.`,
    };
  } catch (error) {
    console.error("BOG_ADMIN_RECEIPT_FETCH_FAILED", {
      retryable: error instanceof BogPaymentError ? error.retryable : true,
      status: error instanceof BogPaymentError ? error.status : null,
    });
    return { ok: false, message: "BOG receipt ახლა ვერ წამოვიღეთ. რამდენიმე წუთში ისევ სცადე; ხელახლა გადახდა არ დაიწყო." };
  }
}

export async function moveOrderKanbanAction(input: KanbanMoveInput): Promise<KanbanMoveResult> {
  const profile = await requirePermission("production.manage");
  if (!profile) return { ok: false, message: "ამ მოქმედებისთვის წარმოების ოპერატორის უფლებაა საჭირო." };
  if (!uuidPattern.test(input.orderId) || !uuidPattern.test(input.operationKey)) {
    return { ok: false, message: "შეკვეთის ან ოპერაციის მონაცემები არასწორია." };
  }

  const admin = createAdminClient() as any;
  if (!admin) return { ok: false, message: "Supabase-ის server კავშირი ჯერ არ არის გამართული." };
  const { data: order, error: readError } = await admin
    .from("orders")
    .select("id,tracking_code,fulfillment_status,payment_status,test_mode")
    .eq("id", input.orderId)
    .maybeSingle();
  if (readError || !order) return { ok: false, message: "შეკვეთა ვერ მოიძებნა ან უკვე შეიცვალა." };

  const allowedFrom: Record<KanbanMoveInput["targetStatus"], string[]> = {
    production_queued: ["order_received", "confirmed"],
    ready_for_delivery: ["quality_check"],
    out_for_delivery: ["ready_for_delivery"],
    delivered: ["out_for_delivery"],
  };
  if (!allowedFrom[input.targetStatus].includes(order.fulfillment_status)) {
    return { ok: false, message: "ბარათი ამ ეტაპზე პირდაპირ ვერ გადავა. გვერდი განაახლე და გადაამოწმე წარმოების რეალური მდგომარეობა." };
  }
  if (input.targetStatus === "production_queued" && !order.test_mode && order.payment_status !== "paid") {
    return { ok: false, message: "რეალური შეკვეთა გადახდის დადასტურებამდე წარმოებაში ვერ გადავა." };
  }

  let rpcName = "";
  let rpcArgs: Record<string, unknown> = {
    requested_order_id: input.orderId,
    actor_profile_id: profile.id,
    operation_key: input.operationKey,
  };
  let successMessage = "სტატუსი განახლდა.";
  if (input.targetStatus === "production_queued") {
    if (!order.test_mode) {
      const replay = await replayedOrderIds(admin, [input.orderId]);
      if (!replay) return { ok: false, message: "გადახდის ისტორია ვერ შემოწმდა." };
      if (replay.has(order.id) && (profile.role !== "owner" || !order.tracking_code
          || input.unfulfilledTracking !== order.tracking_code)) {
        return { ok: false, message: "დაგვიანებული გადახდაა. მფლობელმა უნდა გადაამოწმოს, რომ შეკვეთა ჯერ არ დამზადებულა." };
      }
    }
    rpcName = "confirm_order_for_manual_production";
    successMessage = "შეკვეთა დადასტურდა და წარმოების სამუშაოები შეიქმნა.";
  } else if (input.targetStatus === "ready_for_delivery") {
    rpcName = "approve_manual_order_qc";
    successMessage = "ხარისხის კონტროლი დადასტურდა — შეკვეთა მზადაა საკურიეროსთვის.";
  } else if (input.targetStatus === "out_for_delivery") {
    rpcName = "handoff_order_to_courier";
    rpcArgs = {
      ...rpcArgs,
      requested_courier_name: String(input.courierName ?? "").trim().slice(0, 120),
      requested_courier_reference: String(input.courierReference ?? "").trim().slice(0, 160),
    };
    successMessage = "კურიერზე რეალური გადაცემა დაფიქსირდა.";
  } else {
    rpcName = "mark_manual_order_delivered";
    successMessage = "მიწოდება დადასტურდა და შეკვეთა დასრულდა.";
  }

  const { error } = await admin.rpc(rpcName, rpcArgs);
  if (error) return { ok: false, message: workflowErrorMessage(error) };
  refreshOrderWorkflow();
  return { ok: true, message: successMessage };
}

export async function confirmOrderForProductionAction(formData: FormData) {
  const profile = await requirePermission("production.manage");
  if (!profile) redirect("/login?next=/admin/orders");

  const orderId = field(formData, "order_id");
  const operationKey = field(formData, "operation_key");
  if (!uuidPattern.test(orderId) || !uuidPattern.test(operationKey)) {
    redirect("/admin/orders?error=" + encodeURIComponent("შეკვეთის მონაცემები არასწორია."));
  }

  const admin = createAdminClient() as any;
  if (!admin) redirect("/admin/orders?error=" + encodeURIComponent("Supabase-ის server კავშირი ჯერ არ არის გამართული."));

  const replay = await replayedOrderIds(admin, [orderId]);
  if (!replay || replay.has(orderId)) {
    redirect("/admin/orders?error=" + encodeURIComponent("მფლობელმა უნდა გადაამოწმოს გადახდა და წარმოების ისტორია."));
  }
  const { error } = await admin.rpc("confirm_order_for_manual_production", {
    requested_order_id: orderId,
    actor_profile_id: profile.id,
    operation_key: operationKey,
  });

  if (error) redirect("/admin/orders?error=" + encodeURIComponent(workflowErrorMessage(error)));

  refreshOrderWorkflow();
  redirect("/admin/production?notice=" + encodeURIComponent("შეკვეთა დადასტურდა — წარმოების სამუშაოები რიგშია."));
}

// A read-only connectivity check. No request credentials, bank calls, order
// IDs or signatures. Fixed destinations, no redirects and no user-supplied URL.
export async function checkBogRoutesAction(): Promise<string> {
  const profile = await requirePermission("orders.manage");
  if (!profile || profile.role !== "owner") return "შემოწმება მხოლოდ მფლობელს შეუძლია.";
  if (process.env.VERCEL_ENV !== "production") return "შემოწმება ხელმისაწვდომია მხოლოდ მოქმედ საიტზე.";
  const paths = ["/api/payments/bog/callback", "/api/payments/bog/hooma-plus/callback"];
  const canonical = paths.map(path => "https://hooma.ge" + path);
  const configured = [getBogReturnUrls("").callbackUrl, getBogHoomaPlusReturnUrls("").callbackUrl];
  const results = await Promise.all(["hooma.ge", "www.hooma.ge"].flatMap(host => paths.map(async path => {
    const endpoint = host + path;
    try {
      const response = await fetch("https://" + endpoint, {
        method: "POST", redirect: "manual", cache: "no-store", credentials: "omit",
        signal: AbortSignal.timeout(7000),
      });
      const direct = response.status === 400 && !response.headers.has("location") &&
        (await response.json().catch(() => null))?.received === false;
      return endpoint + " · " + (direct ? "პირდაპირი პასუხი (400)" : "შესამოწმებელია, HTTP " + response.status);
    } catch { return endpoint + " · კავშირი ვერ დამყარდა"; }
  })));
  const sameKey = getBogCallbackPublicKey().replace(/\s/g, "") === BOG_CALLBACK_PUBLIC_KEY.replace(/\s/g, "");
  return [
    configured.every((url, index) => url === canonical[index]) ? "ახალი გადახდების მისამართი სწორია." : "გადაამოწმე ძირითადი დომენი.",
    sameKey ? "საჯარო გასაღები ემთხვევა კოდში მითითებულს." : "საჯარო გასაღები განსხვავდება. შეადარე ბანკის გასაღებს.",
    ...results, "ცარიელ მოთხოვნაზე პასუხი ამოწმებს მისამართს. ბანკის ხელმოწერა ცალკე დასადასტურებელია.",
  ].join("\n");
}

export async function reportPriorDelivery(input: {
  id: string; tracking: string; date: string; confirmed: boolean; finalize: boolean;
}): Promise<KanbanMoveResult> {
  const profile = await requirePermission("orders.manage");
  if (profile?.role !== "owner") return { ok: false, message: "ჩაბარების აღრიცხვა მხოლოდ მფლობელს შეუძლია." };
  if (!input || input.confirmed !== true || typeof input.finalize !== "boolean"
    || !uuidPattern.test(input.id) || typeof input.tracking !== "string"
    || !/^[A-Z0-9-]{6,64}$/.test(input.tracking)
    || (!input.finalize && !/^\d{4}-\d{2}-\d{2}$/.test(input.date))) {
    return { ok: false, message: "გადაამოწმე თარიღი და შეკვეთის ნომერი." };
  }
  const admin = createAdminClient() as any;
  if (!admin) return { ok: false, message: "ბაზა დროებით მიუწვდომელია." };
  // The browser supplies the operator's attestation only. The service-only
  // RPC locks the matching order and reads all financial evidence itself.
  const { data, error } = await admin.rpc("record_bog_prior_delivery_v1", {
    actor_profile_id: profile.id, requested_order_id: input.id,
    requested_tracking: input.tracking, delivered_on: input.finalize ? null : input.date,
    evidence_reference: input.finalize ? null : priorDeliveryReference,
    finalize: input.finalize,
  });
  refreshOrderWorkflow();
  if (error || !["recorded", "delivered", "already_delivered"].includes(data)) {
    return { ok: false, message: error?.message === "SIGNED_PAYMENT_REQUIRED"
      ? "შეკვეთის დახურვას ბანკის ხელმოწერილი დასტური სჭირდება."
      : "ჩანაწერი ვერ დადასტურდა. განაახლე გვერდი და გადაამოწმე თარიღი, გადახდა და წარმოების ისტორია." };
  }
  return { ok: true, message: data === "recorded"
    ? "ჩაბარება შიდა ჩანაწერში შენახულია. განმეორებითი წარმოება დაიბლოკა."
    : "შეკვეთა მიწოდებულად აღირიცხა." };
}
