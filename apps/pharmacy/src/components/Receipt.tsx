/** What the visitor ordered, as the till's paper receipt. Ordered on the page or by the assistant. */
import { dollars } from "@/lib/pharmacy-words";
import type { OrderReceipt } from "@/server/pharmacy-types";

export function Receipt({ receipt, onClose }: { receipt: OrderReceipt; onClose: () => void }) {
  const delivered = receipt.fulfillment === "delivery";
  return (
    <section className="receipt" role="status" aria-labelledby="receipt-heading" data-arrive="" tabIndex={-1}>
      <h2 id="receipt-heading">Your order is placed</h2>
      <p>{receipt.when}</p>
      <p className="receipt-code">
        <small>Your code</small>
        {receipt.code}
      </p>
      <dl className="bill">
        {receipt.lines.map((line) => (
          <div key={line.productId}>
            <dt>
              {line.quantity} × {line.name}
            </dt>
            <dd>{dollars(line.unitPrice.cents * line.quantity)}</dd>
          </div>
        ))}
        {delivered ? (
          <div>
            <dt>Delivery to {receipt.deliveryZone}</dt>
            <dd>{receipt.fee.cents === 0 ? "Free" : receipt.fee.label}</dd>
          </div>
        ) : null}
        <div className="bill-total">
          <dt>Total, paid on {delivered ? "delivery" : "pickup"}</dt>
          <dd>{receipt.total.label}</dd>
        </div>
      </dl>
      {delivered ? null : <p>Pick it up at {receipt.where}.</p>}
      {receipt.prescriptionNote ? <p>{receipt.prescriptionNote}</p> : null}
      <button type="button" className="link-button" onClick={onClose}>
        Close the receipt
      </button>
    </section>
  );
}
