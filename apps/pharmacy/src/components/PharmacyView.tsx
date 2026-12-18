"use client";
/**
 * The pharmacy's own interface, rendered from the page object's snapshot.
 */
import { usePageSnapshot } from "@careroute/agent-kit/react";
import { useState, type FormEvent } from "react";
import type { PharmacyPage } from "@/lib/pharmacy-page-types";
import type { PublicProduct } from "@/server/pharmacy-types";
import { CheckoutForm } from "./CheckoutForm";

interface Props {
  page: PharmacyPage;
  initialProducts: PublicProduct[];
}

export function PharmacyView({ page, initialProducts }: Props) {
  const { info, results, basket, lastOrder } = usePageSnapshot(page);
  const [message, setMessage] = useState<string | null>(null);
  // Until the first search, show the catalog the server rendered.
  const shown = results.criteria === null ? initialProducts : results.products;

  async function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await page.showProducts({ query: String(form.get("query") ?? ""), category: String(form.get("category") ?? "") || undefined });
  }

  async function setQuantity(productId: string, quantity: number) {
    const result = await page.setBasketItem({ productId, quantity });
    setMessage(result.ok ? null : result.reason);
  }

  return (
    <div className="pharmacy">
      <section aria-labelledby="facts-heading" className="card">
        <h1 id="facts-heading">Order medicines</h1>
        <dl className="facts">
          <dt>Address</dt>
          <dd>{info.facts.address}</dd>
          <dt>Opening hours</dt>
          <dd>{info.facts.openingHours}</dd>
          <dt>Accessibility</dt>
          <dd>{info.facts.accessibility}</dd>
          <dt>Prescriptions</dt>
          <dd>{info.facts.prescriptionPolicy}</dd>
          <dt>Delivery</dt>
          <dd>
            {info.deliveryFee.label} to any zone, free from {info.freeDeliveryFrom.label}. Windows:{" "}
            {info.deliveryWindows.map((window) => window.label).join(", ")}.
          </dd>
          <dt>Phone</dt>
          <dd>{info.facts.phone}</dd>
        </dl>
      </section>

      <section aria-labelledby="search-heading" className="card">
        <h2 id="search-heading">Find a product</h2>
        <form onSubmit={onSearch} className="form-grid" role="search">
          <label>
            Name or use
            <input name="query" type="search" placeholder="For example: eye drops" />
          </label>
          <label>
            Category
            <select name="category" defaultValue="">
              <option value="">All categories</option>
              {info.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Search</button>
        </form>
      </section>

      <section aria-labelledby="products-heading" className="card" aria-live="polite">
        <h2 id="products-heading">Products</h2>
        {message ? <p className="notice error">{message}</p> : null}
        {shown.length === 0 ? (
          <p>No products match. Try other words or another category.</p>
        ) : (
          <ul className="slots products">
            {shown.map((product) => (
              <li key={product.id}>
                <div>
                  <strong>{product.name}</strong>
                  {product.requiresPrescription ? <span className="tag">Prescription</span> : null}
                  <span className="meta">
                    {product.usedFor} · {product.pack} · {product.price.label} · {product.availability}
                  </span>
                </div>
                <button type="button" disabled={!product.inStock} onClick={() => setQuantity(product.id, (basket.find((line) => line.productId === product.id)?.quantity ?? 0) + 1)}>
                  {product.inStock ? `Add ${product.name} to basket` : "Out of stock"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="basket-heading" className="card">
        <h2 id="basket-heading">Your basket</h2>
        {basket.length === 0 ? (
          <p>Your basket is empty.</p>
        ) : (
          <table className="basket">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col">Packs</th>
              </tr>
            </thead>
            <tbody>
              {basket.map((line) => (
                <tr key={line.productId}>
                  <td>
                    {line.name}
                    {line.requiresPrescription ? <span className="tag">Prescription</span> : null}
                  </td>
                  <td>{line.price.label}</td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={line.quantity}
                      aria-label={`Packs of ${line.name}`}
                      onChange={(event) => setQuantity(line.productId, Number(event.target.value))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {basket.length > 0 ? <CheckoutForm page={page} info={info} /> : null}

      {lastOrder ? (
        <section aria-labelledby="ordered-heading" className="card success" role="status">
          <h2 id="ordered-heading">Your order is placed</h2>
          <p>
            Code <strong>{lastOrder.code}</strong>. {lastOrder.when}. Total {lastOrder.total.label}.
          </p>
          {lastOrder.prescriptionNote ? <p>{lastOrder.prescriptionNote}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
