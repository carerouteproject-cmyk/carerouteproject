"use client";
/**
 * The shop: the page's beginning with the search, the shelves or the checkout, and the basket
 * in its side panel. Checking out takes the place of the shelves, with the basket beside it.
 */
import { useEffect, useRef, useState } from "react";
import { readPartnerOrder, reportPartnerBooking } from "@/lib/partner-booking";
import { dollars, orderDays } from "@/lib/pharmacy-words";
import type { OrderRequest, PharmacyPage, PharmacySnapshot, Refusal } from "@/lib/pharmacy-page-types";
import type { OrderQuote, PublicProduct } from "@/server/pharmacy-types";
import { Basket } from "./Basket";
import { BasketPanel } from "./BasketPanel";
import { Checkout } from "./Checkout";
import { Hero } from "./Hero";
import { Receipt } from "./Receipt";
import { Shelves } from "./Shelves";

/** How the visitor wants the order, without its products. */
export type Delivery = Omit<OrderRequest, "items">;

interface Props extends Omit<PharmacySnapshot, "version"> {
  page: PharmacyPage | null;
  catalog: PublicProduct[];
}

/** The price and schedule of the basket, read again whenever something in it changes. */
function useQuote(page: PharmacyPage | null, request: OrderRequest | null) {
  const [answer, setAnswer] = useState<{ key: string; quote: OrderQuote | null; refusal: Refusal | null }>({ key: "", quote: null, refusal: null });
  const key = request ? JSON.stringify(request) : "";
  useEffect(() => {
    if (!page || !key) return;
    let current = true;
    const keep = (quote: OrderQuote | null, refusal: Refusal | null) => {
      if (current) setAnswer({ key, quote, refusal });
    };
    page
      .quote(JSON.parse(key) as OrderRequest)
      .then((result) => (result.ok ? keep(result.quote, null) : keep(null, result)))
      .catch(() => keep(null, { ok: false, reason: "The total could not be read. Please try again." }));
    return () => {
      current = false;
    };
  }, [page, key]);
  const fresh = key !== "" && answer.key === key;
  return { quote: fresh ? answer.quote : null, refusal: fresh ? answer.refusal : null };
}

export function Store({ page, info, catalog, results, basket, lastOrder }: Props) {
  const [days] = useState(orderDays);
  const [basketOpen, setBasketOpen] = useState(false);
  const [wantsCheckout, setWantsCheckout] = useState(false);
  const [delivery, setDelivery] = useState<Delivery>(() => ({ fulfillment: "pickup", date: (days[1] ?? days[0])!.date }));
  const [closedReceipt, setClosedReceipt] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const packs = basket.reduce((sum, line) => sum + line.quantity, 0);
  const cents = basket.reduce((sum, line) => sum + line.price.cents * line.quantity, 0);
  const aisle = useRef<HTMLDivElement>(null);
  // A partner site's order, when this page runs inside the pharmacy's booking window.
  const [partner] = useState(readPartnerOrder);
  const [orderBefore] = useState(lastOrder);

  const checkingOut = wantsCheckout && basket.length > 0;
  const request = checkingOut ? { ...delivery, items: basket.map(({ productId, quantity }) => ({ productId, quantity })) } : null;
  const { quote, refusal: quoteRefusal } = useQuote(page, request);
  const receipt = lastOrder && lastOrder.code !== closedReceipt ? lastOrder : null;

  // A search, the visitor's or the assistant's, brings the shelves back.
  useEffect(() => setWantsCheckout(false), [results]);

  // Put the partner's products in the basket and open the checkout, set as they asked.
  useEffect(() => {
    if (!page || !partner) return;
    void page.startPartnerOrder(partner.items).then((result) => {
      if (!result.ok) {
        setRefusal(result.reason);
        return;
      }
      const { items: _items, ...how } = partner;
      setDelivery(how);
      setWantsCheckout(true);
      showAisle();
    });
    // showAisle only scrolls; it needs no dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, partner]);

  // Once ordered here, the window returns the code to the partner's assistant.
  useEffect(() => {
    if (partner && lastOrder && lastOrder !== orderBefore) reportPartnerBooking(lastOrder);
  }, [partner, lastOrder, orderBefore]);

  /** Show the start of the aisle, where the checkout or the receipt has appeared. */
  function showAisle() {
    requestAnimationFrame(() => {
      aisle.current?.scrollIntoView({ block: "start" });
      aisle.current?.querySelector<HTMLElement>("[data-arrive]")?.focus({ preventScroll: true });
    });
  }

  function leaveCheckout() {
    setWantsCheckout(false);
    showAisle();
  }

  /** Change a product's packs. A refusal, such as no stock left, is said on the page. */
  async function setQuantity(productId: string, quantity: number): Promise<boolean> {
    try {
      const result = await page?.setBasketItem({ productId, quantity });
      setRefusal(result && !result.ok ? result.reason : null);
      return Boolean(result?.ok);
    } catch {
      setRefusal("The basket could not be changed. Please try again.");
      return false;
    }
  }

  function closeBasket() {
    setBasketOpen(false);
    // Emptied, its button is gone: the keyboard goes on from the products.
    if (basket.length === 0) showAisle();
  }

  const theBasket = (
    <Basket
      info={info}
      catalog={catalog}
      lines={basket}
      quote={quote}
      refusal={refusal}
      checkingOut={checkingOut}
      onQuantity={setQuantity}
      onCheckout={() => {
        setBasketOpen(false);
        setWantsCheckout(true);
        showAisle();
      }}
      onClose={checkingOut ? undefined : closeBasket}
    />
  );

  return (
    <>
      <Hero page={page} info={info} criteria={results.criteria} />
      <div className={checkingOut ? "wrap shop is-checkout" : "wrap shop"} id="shop">
        <div className="aisle" ref={aisle}>
          {refusal && !basketOpen && !checkingOut ? (
            <p role="alert" className="form-error">
              {refusal}
            </p>
          ) : null}
          {receipt ? <Receipt receipt={receipt} onClose={() => setClosedReceipt(receipt.code)} /> : null}
          {checkingOut && page ? (
            <Checkout
              page={page}
              info={info}
              days={days}
              delivery={delivery}
              onDelivery={(change) => setDelivery({ ...delivery, ...change })}
              quote={quote}
              refusal={quoteRefusal}
              onLeave={leaveCheckout}
            />
          ) : (
            <Shelves
              // Until the first search, the catalog the server rendered.
              products={results.criteria ? results.products : catalog}
              criteria={results.criteria}
              info={info}
              basket={basket}
              ready={page !== null}
              onQuantity={setQuantity}
              onEverything={() => void page?.showProducts({})}
            />
          )}
        </div>
        {checkingOut ? theBasket : null}
      </div>
      <p className="visually-hidden" role="status">
        {packs === 0 ? "" : `${packs} in your basket, ${dollars(cents)}`}
      </p>
      {checkingOut ? null : (
        <BasketPanel packs={packs} cents={cents} open={basketOpen} onOpen={() => setBasketOpen(true)} onClose={closeBasket}>
          {theBasket}
        </BasketPanel>
      )}
    </>
  );
}
