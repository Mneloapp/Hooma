"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CreditCard, ExternalLink, LockKeyhole, MapPin, Sparkles, Truck } from "lucide-react";
import { Button } from "@/components/Button";
import { useCart } from "@/components/CartContext";
import { createOrderAction } from "@/app/auth/actions";
import { useLanguage } from "@/components/LanguageProvider";
import {
  quoteCatalogDelivery,
  type HoomaPlusSummary,
} from "@/lib/commerce/hooma-plus";
import {
  bindCheckoutPaymentOrder,
  clearCheckoutPaymentSession,
  prepareCheckoutPaymentSession,
  sha256CheckoutFingerprint,
} from "@/components/checkout/payment-session-storage";
import { ProductSupplyNotice } from "@/components/ProductSupplyNotice";
import {
  snapshotCartPaymentLines,
  type CartPaymentLineMarker,
} from "@/lib/cart-storage";

const deliveryCityLabels: Record<string, { ka: string; en: string }> = {
  tbilisi: { ka: "თბილისი", en: "Tbilisi" }, batumi: { ka: "ბათუმი", en: "Batumi" },
  kutaisi: { ka: "ქუთაისი", en: "Kutaisi" }, rustavi: { ka: "რუსთავი", en: "Rustavi" },
  gori: { ka: "გორი", en: "Gori" }, zugdidi: { ka: "ზუგდიდი", en: "Zugdidi" },
  poti: { ka: "ფოთი", en: "Poti" }, telavi: { ka: "თელავი", en: "Telavi" },
  other: { ka: "სხვა ქალაქი", en: "Other city" },
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type CheckoutInitialValues = { fullName: string; phone: string; email: string; city: string; addressLine1: string; addressLine2: string; postalCode: string; latitude: number | null; longitude: number | null; googleMapsUrl: string };
type CheckoutFormProps = {
  initialValues: CheckoutInitialValues;
  paymentAvailable: boolean;
  paymentMethods: string[];
  deliveryRulesReady: boolean;
  deliverySummary: HoomaPlusSummary;
};

const moneyKa = new Intl.NumberFormat("ka-GE", {
  style: "currency",
  currency: "GEL",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
});
const moneyEn = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GEL",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
});

export function CheckoutForm({
  initialValues,
  paymentAvailable,
  paymentMethods,
  deliveryRulesReady,
  deliverySummary,
}: CheckoutFormProps) {
  const { language } = useLanguage();
  const georgian = language === "ka";
  const money = georgian ? moneyKa : moneyEn;
  const { items, trackPendingPaymentOrder } = useCart();
  const [message, setMessage] = useState("");
  const [city, setCity] = useState(initialValues.city);
  const [addressLine1, setAddressLine1] = useState(initialValues.addressLine1);
  const [latitude, setLatitude] = useState(initialValues.latitude);
  const [longitude, setLongitude] = useState(initialValues.longitude);
  const [isPending, startTransition] = useTransition();
  const checkoutKey = useRef("");
  const checkoutFingerprint = useRef("");
  const checkoutLines = useRef<CartPaymentLineMarker[] | null>(null);
  const pricesComplete = items.length > 0 && items.every(
    (item) => typeof item.price === "number" && Number.isFinite(item.price) && item.price > 0,
  );
  const subtotal = pricesComplete
    ? items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)
    : 0;
  const subtotalMinor = pricesComplete ? Math.round(subtotal * 100) : 0;
  const unitCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryQuote = quoteCatalogDelivery({
    subtotalMinor,
    unitCount,
    summary: deliverySummary,
  });
  const total = deliveryQuote.totalMinor / 100;
  const delivery = deliveryQuote.deliveryMinor / 100;
  const checkoutAvailable = paymentAvailable && deliveryRulesReady;

  useEffect(() => {
    if (initialValues.city) return;
    const stored = window.localStorage.getItem("hooma-delivery-city") ?? "";
    setCity(deliveryCityLabels[stored]?.[language] ?? stored);
    setLatitude(null);
    setLongitude(null);
  }, [initialValues.city, language]);

  function clearSavedCoordinates() {
    setLatitude(null);
    setLongitude(null);
  }

  async function submit(formData: FormData) {
    if (!checkoutAvailable) {
      setMessage(!deliveryRulesReady
        ? georgian
          ? "მიწოდების პირობები ჯერ არ არის სინქრონიზებული. თანხა არ ჩამოგეჭრება."
          : "Delivery terms are not synchronized yet. You will not be charged."
        : georgian
          ? "BOG ონლაინ გადახდა დროებით მიუწვდომელია. თანხა არ ჩამოგეჭრება."
          : "BOG online payment is temporarily unavailable. You will not be charged.");
      return;
    }
    const currentSubmittedLines = snapshotCartPaymentLines(items);
    if (!currentSubmittedLines) {
      setMessage(georgian
        ? "კალათის უსაფრთხო იდენტიფიკაცია ვერ დასრულდა. განაახლე გვერდი და თავიდან სცადე — ბანკის გვერდზე არ გადაგიყვანთ."
        : "The cart could not be identified safely. Refresh and retry—we will not redirect you to the bank.");
      return;
    }
    const payloadWithoutKey = {
      guest_email: String(formData.get("guest_email") ?? ""),
      guest_phone: String(formData.get("guest_phone") ?? ""),
      full_name: String(formData.get("full_name") ?? ""),
      city: String(formData.get("city") ?? ""),
      address_line_1: String(formData.get("address_line_1") ?? ""),
      address_line_2: String(formData.get("address_line_2") ?? ""),
      postal_code: String(formData.get("postal_code") ?? ""),
      latitude: String(formData.get("latitude") ?? ""),
      longitude: String(formData.get("longitude") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      language,
      expected_total_minor: pricesComplete ? deliveryQuote.totalMinor : null,
      items,
    };
    const paymentFingerprint = await sha256CheckoutFingerprint(JSON.stringify({
      guest_email: payloadWithoutKey.guest_email,
      guest_phone: payloadWithoutKey.guest_phone,
      full_name: payloadWithoutKey.full_name,
      city: payloadWithoutKey.city,
      address_line_1: payloadWithoutKey.address_line_1,
      address_line_2: payloadWithoutKey.address_line_2,
      postal_code: payloadWithoutKey.postal_code,
      latitude: payloadWithoutKey.latitude,
      longitude: payloadWithoutKey.longitude,
      notes: payloadWithoutKey.notes,
      items: items.map((item) => ({
        product_id: item.product_id,
        variant_id: item.variant_id,
        material: item.material,
        color: item.color,
        quantity: item.quantity,
      })),
    }));
    if (!checkoutKey.current || checkoutFingerprint.current !== paymentFingerprint) {
      const prepared = prepareCheckoutPaymentSession(
        paymentFingerprint,
        currentSubmittedLines,
      );
      checkoutKey.current = prepared.checkoutKey;
      checkoutFingerprint.current = paymentFingerprint;
      checkoutLines.current = prepared.submittedLines;
    }
    const submittedCheckoutKey = checkoutKey.current;
    const submittedLines = checkoutLines.current;
    const payload = {
      ...payloadWithoutKey,
      checkout_key: submittedCheckoutKey,
    };
    const actionData = new FormData();
    actionData.set("payload", JSON.stringify(payload));
    startTransition(async () => {
      try {
        const result = await createOrderAction(actionData);
        setMessage(result.message);
        if (result.resetCheckout) {
          clearCheckoutPaymentSession();
          checkoutKey.current = "";
          checkoutFingerprint.current = "";
          checkoutLines.current = null;
        }
        if (result.ok) {
          if (
            !uuidPattern.test(result.orderId)
            || !uuidPattern.test(result.checkoutKey)
          ) {
            setMessage(georgian
              ? "გადახდის სესიის უსაფრთხო იდენტიფიკაცია ვერ დასრულდა. ბანკის გვერდზე არ გადაგიყვანთ — იგივე ღილაკით მოგვიანებით სცადე."
              : "The payment session could not be identified safely. We will not redirect you to the bank—retry later with the same button.");
            return;
          }
          const binding = bindCheckoutPaymentOrder(
            result.orderId,
            result.checkoutKey,
          );
          if (!binding.accepted) {
            setMessage(georgian
              ? "სხვა გადახდის სესია უკვე არის მიბმული ამ ჩანართზე. ბანკის გვერდზე არ გადაგიყვანთ — განაახლე გვერდი და გადაამოწმე სტატუსი."
              : "Another payment session is already bound to this tab. We will not redirect you to the bank—refresh and check its status.");
            return;
          }
          const exactSubmittedLines = result.checkoutKey === submittedCheckoutKey
            ? binding.submittedLines ?? submittedLines
            : null;
          trackPendingPaymentOrder(result.orderId, exactSubmittedLines);
          window.location.assign(result.redirectUrl);
        }
      } catch {
        setMessage(georgian
          ? "კავშირი დროებით შეწყდა. თანხის ორჯერ ჩამოჭრის თავიდან ასაცილებლად იგივე გადახდის სესიას შევინარჩუნებთ — სცადე ხელახლა."
          : "The connection was interrupted. We will keep the same payment session to prevent duplicate charges; try again.");
      }
    });
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 lg:py-12 lg:px-8">
      <form action={submit} className="order-2 min-w-0 space-y-6 lg:order-1">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-hooma-muted">{georgian ? "უსაფრთხო გადახდა" : "Secure checkout"}</p>
          <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">{georgian ? "შეკვეთის გაფორმება" : "Complete your order"}</h1>
          <p className="mt-3 text-hooma-muted">{georgian ? "სრული თანხა გადაიხდება საქართველოს ბანკის (BOG) უსაფრთხო გვერდზე. განვადება და თანხის გაყოფა არ გამოიყენება; წარმოებას გადახდის დადასტურების შემდეგ ოპერატორი ამოწმებს." : "The full amount is paid on Bank of Georgia’s (BOG) secure page. Installments and split payments are not used; an operator reviews the order after payment confirmation."}</p>
        </div>
        <div className={`rounded-2xl border p-4 text-sm ${checkoutAvailable ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
          <div className="flex items-start gap-3">
            {checkoutAvailable ? <LockKeyhole className="mt-0.5 shrink-0" size={18} /> : <CreditCard className="mt-0.5 shrink-0" size={18} />}
            <div>
              <p className="font-semibold">{checkoutAvailable ? (georgian ? "საქართველოს ბანკით სრული გადახდა" : "Bank of Georgia full payment") : (georgian ? "გადახდა დროებით მიუწვდომელია" : "Payment temporarily unavailable")}</p>
              <p className="mt-1 leading-6">{checkoutAvailable
                ? (georgian
                  ? `ხელმისაწვდომია: ${paymentMethods.map((method) => method === "card" ? "ბარათი" : method === "apple_pay" ? "Apple Pay" : "Google Pay").join(", ")}. ბარათის სრული მონაცემები Hooma-ში არ ინახება.`
                  : `Available: ${paymentMethods.map((method) => method === "card" ? "Card" : method === "apple_pay" ? "Apple Pay" : "Google Pay").join(", ")}. Hooma does not store full card details.`)
                : !deliveryRulesReady
                  ? (georgian ? "მიწოდების ახალი წესების migration ჯერ არ არის გააქტიურებული." : "The new delivery-rules migration is not active yet.")
                  : (georgian ? "შეკვეთას ვერ გააგზავნი და თანხა არ ჩამოგეჭრება, სანამ საბანკო კავშირი არ გააქტიურდება." : "The order cannot be submitted and you will not be charged until the bank connection is activated.")}</p>
            </div>
          </div>
        </div>
        <fieldset disabled={!checkoutAvailable || isPending} className="space-y-5 disabled:opacity-60">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">{georgian ? "სახელი და გვარი" : "Full name"}<input name="full_name" autoComplete="name" required defaultValue={initialValues.fullName} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label>
            <label className="block text-sm font-medium">{georgian ? "ტელეფონი" : "Phone"}<input name="guest_phone" type="tel" autoComplete="tel" required defaultValue={initialValues.phone} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label>
            <label className="block text-sm font-medium">{georgian ? "ანგარიშის ელფოსტა" : "Account email"}<input name="guest_email" type="email" autoComplete="email" required readOnly aria-readonly="true" defaultValue={initialValues.email} className="mt-2 w-full cursor-not-allowed rounded-full border border-hooma-text/10 bg-hooma-panel/70 px-4 py-3 text-hooma-muted outline-none" /><span className="mt-1 block text-xs font-normal text-hooma-muted">{georgian ? "ქვითარი და სტატუსი ამ ანგარიშის ელფოსტას უკავშირდება." : "The receipt and status are linked to this account email."}</span></label>
            <label className="block text-sm font-medium">{georgian ? "ქალაქი" : "City"}<input name="city" autoComplete="address-level2" required value={city} onChange={(event) => { setCity(event.target.value); clearSavedCoordinates(); }} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label>
          </div>
          <input type="hidden" name="latitude" value={latitude ?? ""} /><input type="hidden" name="longitude" value={longitude ?? ""} />
          {initialValues.googleMapsUrl && latitude !== null && longitude !== null ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><span className="inline-flex items-center gap-2 font-semibold"><MapPin size={16} />{georgian ? "შენახული ზუსტი ლოკაცია დაემატება შეკვეთას" : "Your saved exact location will be added to the order"}</span><a href={initialValues.googleMapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold underline">{georgian ? "რუკაზე ნახვა" : "View map"}<ExternalLink size={13} /></a></div> : null}
          <label className="block text-sm font-medium">{georgian ? "მიწოდების მისამართი" : "Delivery address"}<input name="address_line_1" autoComplete="address-line1" required value={addressLine1} onChange={(event) => { setAddressLine1(event.target.value); clearSavedCoordinates(); }} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">{georgian ? "სადარბაზო, სართული, ბინა" : "Entrance, floor, apartment"}<input name="address_line_2" autoComplete="address-line2" defaultValue={initialValues.addressLine2} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label><label className="block text-sm font-medium">{georgian ? "საფოსტო ინდექსი" : "Postal code"}<input name="postal_code" autoComplete="postal-code" defaultValue={initialValues.postalCode} className="mt-2 w-full rounded-full border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label></div>
          <label className="block text-sm font-medium">{georgian ? "შენიშვნა" : "Notes"}<textarea name="notes" rows={4} className="mt-2 w-full rounded-[1.5rem] border border-hooma-text/10 px-4 py-3 outline-none focus:border-hooma-accent" /></label>
        </fieldset>
        <ProductSupplyNotice />
        {message ? <p role="alert" aria-live="polite" className="rounded-2xl bg-hooma-panel p-4 text-sm text-hooma-text">{message}</p> : null}
        <Button className="w-full" disabled={!items.length || !pricesComplete || isPending || !checkoutAvailable}>{isPending ? (georgian ? "გადახდა მზადდება..." : "Preparing payment...") : pricesComplete ? (georgian ? `${money.format(total)} — სრული თანხის გადახდა` : `Pay ${money.format(total)} in full`) : (georgian ? "ფასი გადასამოწმებელია" : "Price requires review")}</Button>
      </form>
      <aside className="order-1 h-fit min-w-0 rounded-lg border border-hooma-text/10 bg-white p-5 lg:order-2 lg:sticky lg:top-36">
        <h2 className="text-xl font-medium">{georgian ? "შეკვეთის შეჯამება" : "Order summary"}</h2>
        <div className="mt-5 space-y-4">
          {items.length ? items.map((item) => (
            <div key={`${item.product_id}-${item.variant_id}-${item.material}-${item.color}`} className="border-b border-hooma-text/10 pb-4 last:border-0">
              <div className="flex justify-between gap-4">
                <p className="font-medium">{georgian ? item.name : item.product_name}</p>
                <p className="text-sm text-hooma-muted">x{item.quantity}</p>
              </div>
              <p className="mt-1 text-sm text-hooma-muted">{item.size_label} / {item.material} / {item.color}</p>
              <p className="mt-2 text-sm font-medium">{typeof item.price === "number" ? money.format(item.price * item.quantity) : item.pricePlaceholder}</p>
            </div>
          )) : <p className="text-sm text-hooma-muted">{georgian ? "კალათა ცარიელია." : "Your cart is empty."}</p>}
        </div>
        {items.length && pricesComplete ? (
          <div className={`mt-5 rounded-2xl border p-4 text-sm ${
            deliveryQuote.deliveryMinor === 0
              ? "border-emerald-200 bg-emerald-50 text-emerald-950"
              : "border-hooma-text/10 bg-hooma-panel/60 text-hooma-text"
          }`}>
            <div className="flex items-start gap-3">
              {deliveryQuote.benefitCode === "hooma_plus"
                ? <Sparkles className="mt-0.5 shrink-0" size={18} />
                : <Truck className="mt-0.5 shrink-0" size={18} />}
              <div>
                <p className="font-semibold">
                  {deliveryQuote.benefitCode === "hooma_plus"
                    ? (georgian ? "Hooma+ — უფასო მიწოდება" : "Hooma+ — free delivery")
                    : deliveryQuote.benefitCode === "subtotal_threshold"
                      ? (georgian ? "100₾-დან — უფასო მიწოდება" : "From ₾100 — free delivery")
                      : deliveryQuote.benefitCode === "welcome_units"
                        ? (georgian ? "ახალი მომხმარებლის უფასო მიწოდება" : "New-customer free delivery")
                        : (georgian ? "სტანდარტული მიწოდება — 5₾" : "Standard delivery — ₾5")}
                </p>
                <p className="mt-1 leading-6">
                  {deliveryQuote.benefitCode === "welcome_units"
                    ? (georgian
                      ? `გადახდის დადასტურების შემდეგ უფასო მიწოდების ${deliveryQuote.welcomeUnitsRemainingAfterPayment} პროდუქტის ერთეული დაგრჩება.`
                      : `After payment, ${deliveryQuote.welcomeUnitsRemainingAfterPayment} free-delivery product units will remain.`)
                    : deliveryQuote.benefitCode === "standard_fee" && deliverySummary.welcomeUnitsRemaining > 0
                      ? (georgian
                        ? `დარჩენილია ${deliverySummary.welcomeUnitsRemaining} უფასო ერთეული, კალათაში კი ${unitCount}-ია. ამ ბენეფიტისთვის კალათა დარჩენილ რაოდენობაში უნდა ჩაეტიოს.`
                        : `${deliverySummary.welcomeUnitsRemaining} free units remain, while this cart has ${unitCount}. The whole cart must fit within the remaining units.`)
                      : deliveryQuote.benefitCode === "standard_fee"
                        ? (georgian
                          ? `${money.format(deliveryQuote.amountUntilFreeDeliveryMinor / 100)} დაამატე, რომ პროდუქტის ჯამმა 100₾-ს მიაღწიოს და მიწოდება უფასო გახდეს.`
                          : `Add ${money.format(deliveryQuote.amountUntilFreeDeliveryMinor / 100)} so the product subtotal reaches ₾100 and delivery becomes free.`)
                        : deliveryQuote.benefitCode === "hooma_plus"
                          ? (georgian ? "აქტიური წევრობა პირველ 10 უფასო ერთეულს არ ხარჯავს." : "Active membership does not use your first 10 free units.")
                          : (georgian ? "პროდუქტის ჯამი მინიმუმ 100₾-ია." : "The product subtotal is at least ₾100.")}
                </p>
              </div>
            </div>
          </div>
        ) : null}
        {items.length ? <dl className="mt-5 space-y-3 border-t border-hooma-text/10 pt-5 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-hooma-muted">{georgian ? "პროდუქტები" : "Subtotal"}</dt><dd className="font-semibold">{pricesComplete ? money.format(subtotal) : "—"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-hooma-muted">{georgian ? "მიწოდება" : "Delivery"}</dt><dd className="font-semibold">{pricesComplete ? delivery === 0 ? (georgian ? "უფასო" : "Free") : money.format(delivery) : "—"}</dd></div>
          <div className="flex justify-between gap-4 border-t border-hooma-text/10 pt-3 text-base"><dt className="font-semibold">{georgian ? "სულ გადასახდელი" : "Total due"}</dt><dd className="font-semibold">{pricesComplete ? money.format(total) : "—"}</dd></div>
        </dl> : null}
        {items.length ? <p className="mt-4 text-xs leading-5 text-hooma-muted">{georgian ? "მიწოდების საბოლოო თანხა და ბენეფიტი სერვერზე ხელახლა მოწმდება გადახდის შექმნამდე." : "The final delivery fee and benefit are revalidated on the server before payment is created."}</p> : null}
      </aside>
    </div>
  );
}
