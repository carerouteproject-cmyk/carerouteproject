/**
 * The basket's products and their price, shown in the side panel. While checking out it becomes the bill, with the
 * delivery and the total the pharmacy's own rules gave.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { dollars, nameOf } from "@/lib/pharmacy-words";
import type { BasketLine } from "@/lib/pharmacy-page-types";
import type { OrderQuote, PharmacyInfo, PublicProduct } from "@/server/pharmacy-types";
import { ProductPhoto } from "./ProductPhoto";
import { Quantity } from "./Quantity";

interface Props {
  info: PharmacyInfo;
  /** The whole catalog, for the products' photos. */
  catalog: PublicProduct[];
  lines: BasketLine[];
  quote: OrderQuote | null;
  /** Why the last change was not possible. */
  refusal: string | null;
  checkingOut: boolean;
  onQuantity: (productId: string, quantity: number) => void;
  onCheckout: () => void;
  /** Closes the panel the basket is in, when it is in one. */
  onClose?: () => void;
}

export function Basket({ info, catalog, lines, quote, refusal, checkingOut, onQuantity, onCheckout, onClose }: Props) {
  const items = lines.reduce((sum, line) => sum + line.price.cents * line.quantity, 0);
  const packs = lines.reduce((sum, line) => sum + line.quantity, 0);
  const free = info.freeDeliveryFrom.cents;

  return (
    <aside id="basket" className="basket" aria-labelledby="basket-heading">
      <div className="basket-head">
        <Icon name="basket" />
        <h2 id="basket-heading">Your basket</h2>
        <span className="basket-count" aria-hidden="true">
          {packs}
        </span>
        {onClose ? (
          <button type="button" className="round-toggle" aria-label="Close the basket" onClick={onClose}>
            <Icon name="close" />
          </button>
        ) : null}
      </div>
      {refusal ? (
        <p role="alert" className="form-error">
          {refusal}
        </p>
      ) : null}
      {lines.length === 0 ? (
        <p className="basket-empty">It is empty. Add something from the shelves, or ask the assistant to do it.</p>
      ) : (
        <>
          <ul className="basket-lines">
            {lines.map((line) => {
              const product = catalog.find((item) => item.id === line.productId);
              return (
                <li key={line.productId}>
                  <span className="basket-pack">{product ? <ProductPhoto product={product} /> : null}</span>
                  <p>
                    <b>{nameOf(line.name)}</b>
                    <span>{dollars(line.price.cents * line.quantity)}</span>
                  </p>
                  <Quantity name={line.name} quantity={line.quantity} onChange={(next) => onQuantity(line.productId, next)} />
                </li>
              );
            })}
          </ul>
          <dl className="bill">
            <div>
              <dt>Products</dt>
              <dd>{dollars(items)}</dd>
            </div>
            {checkingOut && quote ? (
              <>
                <div>
                  <dt>{quote.fulfillment === "delivery" ? "Delivery" : "Pickup"}</dt>
                  <dd>{quote.fee.cents === 0 ? "Free" : quote.fee.label}</dd>
                </div>
                <div className="bill-total">
                  <dt>Total</dt>
                  <dd>{quote.total.label}</dd>
                </div>
              </>
            ) : null}
          </dl>
          {checkingOut ? null : (
            <>
              <div className="free-delivery">
                <p>{items >= free ? "Your delivery is free." : `${dollars(free - items)} more for free delivery`}</p>
                <span aria-hidden="true">
                  <i style={{ width: `${Math.min(100, (items / free) * 100)}%` }} />
                </span>
              </div>
              <button type="button" className="btn btn-dark" onClick={onCheckout}>
                Check out
              </button>
            </>
          )}
          {lines.some((line) => line.requiresPrescription) ? (
            <p className="basket-note">
              <Icon name="note" /> The pharmacist checks your prescription before you get it.
            </p>
          ) : null}
        </>
      )}
    </aside>
  );
}
