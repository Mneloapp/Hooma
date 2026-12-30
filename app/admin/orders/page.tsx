import { BogRecoveryAlerts } from "./BogRecoveryAlerts";
import { OperationsAutoRefresh } from "@/components/admin/OperationsAutoRefresh";
import { replayedOrderIds } from "./replay-guard";
import { BogReview } from "./BogReview";
import { Activity, ClipboardCheck, Factory, LayoutDashboard } from "lucide-react";
import { redirect } from "next/navigation";
import {
  BogPaymentSessionsPanel,
  type BogPaymentSessionCard,
} from "@/components/admin/BogPaymentSessionsPanel";
import { OrderOperationsKanban, type OperationsKanbanCard } from "@/components/admin/OrderOperationsKanban";
import { hasPermission } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requirePermission } from "@/lib/supabase/server";
import {
  isOrderVisibleInHistory,
  ORDER_HISTORY_POSTGREST_FILTER,
} from "@/lib/orders/visibility";

type Order = {
  id: string;
  customer_id: string | null;
  guest_email: string | null;
  guest_phone: string | null;
  payment_status: string;
  subtotal: number | string | null;
  delivery_fee: number | string | null;
  delivery_benefit_code: string;
  total: number | string | null;
  delivery_address: Record<string, unknown> | null;
  fulfillment_status: string;
  tracking_code: string | null;
  test_mode: boolean;
  created_at: string;
  updated_at: string;
};
type OrderItem = {
  id: string;
  order_id: string;
  product_name: string | null;
  sku: string | null;
  size_label: string | null;
  material: string | null;
  color: string | null;
  quantity: number;
};
type Customer = { id: string; email: string | null; full_name: string | null; phone: string | null };
type PrintJob = { order_item_id: string; status: string };
type PaymentAttempt = { id: string; order_id: string; provider_payment_id: string | null };
type CancellationRefund = {
  order_id: string;
  status: "processing" | "refund_submitted" | "submission_failed" | "review_required" | "refunded";
  refund_amount: number | string;
};

const OPEN_OPERATIONAL_STATUSES = [
  "order_received",
  "confirmed",
  "production_queued",
  "in_production",
  "quality_check",
  "ready_for_delivery",
  "out_for_delivery",
] as const;
const CLOSED_OPERATIONAL_STATUSES = ["delivered", "cancelled"] as const;
const PAYMENT_SESSION_STATUSES = ["unpaid", "failed"] as const;
const CLOSED_OPERATIONAL_HISTORY_LIMIT = 150;
const PAYMENT_SESSION_HISTORY_LIMIT = 100;

const dateFormat = new Intl.DateTimeFormat("ka-GE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Tbilisi",
});

function addressText(address: Record<string, unknown> | null) {
  if (!address) return "მისამართი არ არის მითითებული";
  return [address.city, address.address_line_1, address.address_line_2]
    .filter((value): value is string => typeof value === "string" && Boolean(value))
    .join(", ") || "მისამართი არ არის მითითებული";
}

function addressMapUrl(address: Record<string, unknown> | null) {
  const value = address?.google_maps_url;
  return typeof value === "string" && value.startsWith("https://www.google.com/maps/") ? value : null;
}

export default async function AdminOrdersPage() {
  const profile = await requirePermission("orders.manage");
  if (isSupabaseConfigured() && !profile) redirect("/login?next=/admin/orders");
  const canMove = Boolean(profile && hasPermission(profile.role, "production.manage"));
  const admin = createAdminClient() as any;

  const orderSelect = "id,customer_id,guest_email,guest_phone,payment_status,subtotal,delivery_fee,delivery_benefit_code,total,delivery_address,fulfillment_status,tracking_code,test_mode,created_at,updated_at";
  const [openOrderResult, closedOrderResult, paymentSessionResult] = admin
    ? await Promise.all([
      admin
        .from("orders")
        .select(orderSelect)
        .or(ORDER_HISTORY_POSTGREST_FILTER)
        .in("fulfillment_status", [...OPEN_OPERATIONAL_STATUSES])
        .order("updated_at", { ascending: false }),
      admin
        .from("orders")
        .select(orderSelect)
        .or(ORDER_HISTORY_POSTGREST_FILTER)
        .in("fulfillment_status", [...CLOSED_OPERATIONAL_STATUSES])
        .order("updated_at", { ascending: false })
        .limit(CLOSED_OPERATIONAL_HISTORY_LIMIT),
      admin
        .from("orders")
        .select(orderSelect)
        .eq("test_mode", false)
        .in("payment_status", [...PAYMENT_SESSION_STATUSES])
        .order("updated_at", { ascending: false })
        .limit(PAYMENT_SESSION_HISTORY_LIMIT),
    ])
    : [
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    ];
  const operationalOrderMap = new Map<string, Order>();
  for (const order of [
    ...((openOrderResult.data ?? []) as Order[]),
    ...((closedOrderResult.data ?? []) as Order[]),
  ]) {
    if (isOrderVisibleInHistory(order.payment_status, order.test_mode)) {
      operationalOrderMap.set(order.id, order);
    }
  }
  const orders = [...operationalOrderMap.values()];
  const paymentSessionOrders = ((paymentSessionResult.data ?? []) as Order[])
    .filter((order) => !order.test_mode && PAYMENT_SESSION_STATUSES.includes(
      order.payment_status as (typeof PAYMENT_SESSION_STATUSES)[number],
    ));
  const orderError = openOrderResult.error ?? closedOrderResult.error;
  const paymentSessionError = paymentSessionResult.error;
  const orderIds = orders.map((order) => order.id);
  const allVisibleOrders = [...orders, ...paymentSessionOrders];
  const allVisibleOrderIds = [...new Set(allVisibleOrders.map((order) => order.id))];
  const customerIds = [...new Set(allVisibleOrders
    .map((order) => order.customer_id)
    .filter((id): id is string => Boolean(id)))];

  const [{ data: itemRows }, { data: customerRows }, { data: attemptRows }, { data: cancellationRows }] = admin ? await Promise.all([
    orderIds.length ? admin.from("order_items").select("id,order_id,product_name,sku,size_label,material,color,quantity").in("order_id", orderIds).order("created_at") : Promise.resolve({ data: [] }),
    customerIds.length ? admin.from("customers").select("id,email,full_name,phone").in("id", customerIds) : Promise.resolve({ data: [] }),
    allVisibleOrderIds.length ? admin.from("payment_attempts").select("id,order_id,provider_payment_id").in("order_id", allVisibleOrderIds).eq("provider", "bog").order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    orderIds.length ? admin.from("order_cancellation_refunds").select("order_id,status,refund_amount").in("order_id", orderIds) : Promise.resolve({ data: [] }),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const items = (itemRows ?? []) as OrderItem[];
  const itemIds = items.map((item) => item.id);
  const { data: jobRows } = admin && itemIds.length ? await admin.from("print_jobs").select("order_item_id,status").in("order_item_id", itemIds).limit(5000) : { data: [] };
  const jobs = (jobRows ?? []) as PrintJob[];

  const customers = new Map(((customerRows ?? []) as Customer[]).map((customer) => [customer.id, customer]));
  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of items) itemsByOrder.set(item.order_id, [...(itemsByOrder.get(item.order_id) ?? []), item]);
  const itemOrder = new Map(items.map((item) => [item.id, item.order_id]));
  const jobsByOrder = new Map<string, PrintJob[]>();
  for (const job of jobs) {
    const orderId = itemOrder.get(job.order_item_id);
    if (orderId) jobsByOrder.set(orderId, [...(jobsByOrder.get(orderId) ?? []), job]);
  }
  const attemptByOrder = new Map<string, PaymentAttempt>();
  for (const attempt of (attemptRows ?? []) as PaymentAttempt[]) {
    if (!attemptByOrder.has(attempt.order_id)) attemptByOrder.set(attempt.order_id, attempt);
  }
  const cancellationByOrder = new Map(((cancellationRows ?? []) as CancellationRefund[]).map((refund) => [refund.order_id, refund]));

  const paymentSessionCards: BogPaymentSessionCard[] = paymentSessionOrders.map((order) => {
    const customer = order.customer_id ? customers.get(order.customer_id) : null;
    return {
      orderId: order.id,
      label: `#${order.tracking_code ?? order.id.slice(0, 8).toUpperCase()}`,
      paymentStatus: order.payment_status as BogPaymentSessionCard["paymentStatus"],
      total: Number(order.total ?? 0),
      customerName: customer?.full_name || String(order.delivery_address?.full_name ?? "მომხმარებელი"),
      customerContact: customer?.phone || order.guest_phone || customer?.email || order.guest_email || "კონტაქტი არ არის",
      createdAtLabel: dateFormat.format(new Date(order.created_at)),
      updatedAtLabel: dateFormat.format(new Date(order.updated_at)),
      canReconcile: Boolean(attemptByOrder.get(order.id)?.provider_payment_id),
    };
  });

  const paidIncoming = orders.filter(o => !o.test_mode && o.payment_status === "paid"
    && ["order_received", "confirmed"].includes(o.fulfillment_status)).map(o => o.id);
  const incomingIds = orders.filter(o => !o.test_mode && ["paid", "review_required"].includes(o.payment_status)
    && ["order_received", "confirmed"].includes(o.fulfillment_status)).map(o => o.id);
  const [replayed, reports] = admin && incomingIds.length ? await Promise.all([
    replayedOrderIds(admin, incomingIds),
    admin.from("order_events").select("order_id,details").in("order_id", incomingIds)
      .eq("event_type", "prior_delivery_reported").eq("is_customer_visible", false),
  ]) : [new Set<string>(), { data: [] }];
  const reportDates = new Map<string, string>();
  for (const row of reports.data ?? []) {
    if (typeof row.details?.delivered_on === "string") reportDates.set(row.order_id, row.details.delivered_on);
  }
  const cards: OperationsKanbanCard[] = orders.map((order) => {
    const customer = order.customer_id ? customers.get(order.customer_id) : null;
    const orderItems = itemsByOrder.get(order.id) ?? [];
    const orderJobs = jobsByOrder.get(order.id) ?? [];
    const cancellation = cancellationByOrder.get(order.id);
    const orderCancelled = order.fulfillment_status === "cancelled";
    const cancellationStatus = cancellation?.status
      ?? (order.payment_status === "refunded"
        ? orderCancelled ? "refunded" : "review_required"
        : null);
    const operationalRefundHold = Boolean(cancellationStatus && !orderCancelled);
    return {
      id: order.id,
      label: `#${order.tracking_code ?? order.id.slice(0, 8).toUpperCase()}`,
      fulfillmentStatus: order.fulfillment_status,
      subtotal: Number(order.subtotal ?? 0),
      deliveryFee: Number(order.delivery_fee ?? 0),
      deliveryBenefitCode: order.delivery_benefit_code,
      total: Number(order.total ?? 0),
      createdAtLabel: dateFormat.format(new Date(order.created_at)),
      customerName: customer?.full_name || String(order.delivery_address?.full_name ?? "მომხმარებელი"),
      customerContact: customer?.phone || order.guest_phone || customer?.email || order.guest_email || "კონტაქტი არ არის",
      address: addressText(order.delivery_address),
      mapUrl: addressMapUrl(order.delivery_address),
      paymentReady: !cancellationStatus && (order.test_mode || order.payment_status === "paid"),
      paymentStatus: order.payment_status,
      cancellationStatus,
      operationalRefundHold,
      replayReview: paidIncoming.includes(order.id) && (!replayed || replayed.has(order.id)),
      canConfirmUnfulfilled: Boolean(replayed && !reports.error && !reportDates.has(order.id) && profile?.role === "owner"),
      priorDate: reportDates.get(order.id) ?? null,
      canReportDelivery: Boolean(profile?.role === "owner" && !reports.error && replayed?.has(order.id)
        && order.fulfillment_status === "order_received" && order.tracking_code && !cancellationStatus && !orderJobs.length),
      refundAmount: Number(cancellation?.refund_amount ?? order.total ?? 0),
      canReconcile: !order.test_mode
        && order.payment_status !== "refunded"
        && Boolean(attemptByOrder.get(order.id)?.provider_payment_id),
      testMode: order.test_mode,
      items: orderItems.map((item) => ({
        id: item.id,
        name: item.product_name || "ინდივიდუალური პროდუქტი",
        configuration: [item.sku, item.size_label, item.material, item.color].filter(Boolean).join(" · ") || "კონფიგურაცია არ არის",
        quantity: item.quantity,
      })),
      jobs: {
        total: orderJobs.length,
        queued: orderJobs.filter((job) => job.status === "queued").length,
        preparing: orderJobs.filter((job) => job.status === "preparing").length,
        active: orderJobs.filter((job) => ["printing", "paused"].includes(job.status)).length,
        completed: orderJobs.filter((job) => ["completed", "quality_check", "approved"].includes(job.status)).length,
        failed: orderJobs.filter((job) => ["failed", "awaiting_approval"].includes(job.status)).length,
      },
    };
  });

  const incoming = cards.filter(card => !card.priorDate && ["order_received", "confirmed"].includes(card.fulfillmentStatus)).length;
  const active = orders.filter((order) => ["production_queued", "in_production", "quality_check"].includes(order.fulfillment_status)).length;
  const ready = orders.filter((order) => ["ready_for_delivery", "out_for_delivery"].includes(order.fulfillment_status)).length;

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-hooma-muted">Order & production operations</p>
          <h1 className="mt-3 text-4xl font-medium">შეკვეთების კანბანი</h1>
          <p className="mt-3 max-w-4xl text-sm leading-6 text-hooma-muted">აქ ჩანს მხოლოდ გადახდით დადასტურებული, საბანკო შემოწმებაზე მყოფი და თანხა დაბრუნებული შეკვეთები. დაუსრულებელი ან უარყოფილი გადახდის სესიები ოპერაციულ შეკვეთად არ ითვლება. წარმოების ეტაპები რეალური print job-ების მდგომარეობას მიჰყვება.</p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center sm:min-w-[460px]">
          <div className="rounded-2xl bg-white/80 p-4 shadow-sm"><LayoutDashboard size={17} className="mx-auto text-amber-700" /><p className="mt-2 text-xs text-hooma-muted">შემოსული</p><p className="mt-1 text-2xl font-semibold">{incoming}</p></div>
          <div className="rounded-2xl bg-white/80 p-4 shadow-sm"><Factory size={17} className="mx-auto text-blue-700" /><p className="mt-2 text-xs text-hooma-muted">წარმოება</p><p className="mt-1 text-2xl font-semibold">{active}</p></div>
          <div className="rounded-2xl bg-white/80 p-4 shadow-sm"><ClipboardCheck size={17} className="mx-auto text-emerald-700" /><p className="mt-2 text-xs text-hooma-muted">მიწოდება</p><p className="mt-1 text-2xl font-semibold">{ready}</p></div>
        </div>
      </div>

      {orderError ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">შეკვეთების წაკითხვა ვერ მოხერხდა. შეამოწმე Supabase კავშირი და migrations.</p> : null}
      <OperationsAutoRefresh />
      {profile?.role === "owner" && <BogRecoveryAlerts pending={paymentSessionOrders
        .filter(order => order.payment_status === "unpaid")
        .map(order => ({
          code: order.tracking_code || order.id.slice(0, 8).toUpperCase(),
          createdAt: order.created_at,
          attempt: attemptByOrder.get(order.id),
        }))} />}
      {profile?.role === "owner" && <BogReview entries={orders
        .filter(order => !order.test_mode && order.payment_status === "review_required")
        .map(order => ({
          code: order.tracking_code || order.id.slice(0, 8).toUpperCase(),
          date: dateFormat.format(new Date(order.created_at)),
          total: Number(order.total),
          attempt: attemptByOrder.get(order.id),
        }))} />}
      <BogPaymentSessionsPanel sessions={paymentSessionCards} loadError={Boolean(paymentSessionError)} />
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-950"><Activity size={18} className="mt-1 shrink-0" /><p><strong>ოპერაციული წესი:</strong> შემოსული შეკვეთა, QC, კურიერზე გადაცემა და მიწოდება შეიძლება გადაიტანო ხელით. „წარმოების რიგი → წარმოებაში → QC“ იცვლება მხოლოდ პრინტერის მინიჭების, ფიზიკური გაშვებისა და დასრულების რეალური ჩანაწერებით.</p></div>
      <OrderOperationsKanban cards={cards} canMove={canMove} />
    </div>
  );
}
