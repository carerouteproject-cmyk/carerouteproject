"use client";
/**
 * The products, in one row that slides sideways, so the whole catalog takes one screen.
 * Arrows, a finger, a trackpad or the Tab key move it. Adding a product sends its photo
 * flying to the basket.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { PhoneLink } from "@careroute/agent-kit/partner-page";
import { useEffect, useRef, useState } from "react";
import { flyToBasket } from "@/lib/fly-to-basket";
import type { BasketLine, PharmacySnapshot } from "@/lib/pharmacy-page-types";
import { nameOf } from "@/lib/pharmacy-words";
import type { PharmacyInfo, PublicProduct } from "@/server/pharmacy-types";
import { ProductPhoto } from "./ProductPhoto";
import { Quantity } from "./Quantity";

interface Props {
  products: PublicProduct[];
  criteria: PharmacySnapshot["results"]["criteria"];
  info: PharmacyInfo;
  basket: BasketLine[];
  /** Whether the basket can be changed yet. */
  ready: boolean;
  /** Change a product's packs. Answers whether it was possible. */
  onQuantity: (productId: string, quantity: number) => Promise<boolean>;
  onEverything: () => void;
}

/** What the shelves are showing, in words. */
function titleOf(criteria: Props["criteria"], info: PharmacyInfo): string {
  if (criteria?.query) return `Results for “${criteria.query}”`;
  return info.categories.find((category) => category.id === criteria?.category)?.name ?? "Everything on our shelves";
}

/** The row's position: whether there is more before and after what is in view. */
function useRow(products: PublicProduct[]) {
  const row = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const look = () => {
      const before = element.scrollLeft > 8;
      const after = element.scrollLeft < element.scrollWidth - element.clientWidth - 8;
      setMore((last) => (last.before === before && last.after === after ? last : { before, after }));
    };
    // Other products start from the first one.
    element.scrollLeft = 0;
    look();
    element.addEventListener("scroll", look, { passive: true });
    const sizes = new ResizeObserver(look);
    sizes.observe(element);
    return () => {
      element.removeEventListener("scroll", look);
      sizes.disconnect();
    };
  }, [products]);

  /** Slide to the next products, or back. Some of the last ones stay in view. */
  function slide(direction: 1 | -1) {
    const element = row.current;
    const card = element?.querySelector("li")?.getBoundingClientRect().width ?? 0;
    if (!element || !card) return;
    const cards = Math.max(1, Math.floor(element.clientWidth / card) - 1);
    const still = document.documentElement.classList.contains("still") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({ left: direction * cards * card, behavior: still ? "auto" : "smooth" });
  }

  return { row, more, slide };
}

export function Shelves({ products, criteria, info, basket, ready, onQuantity, onEverything }: Props) {
  const { row, more, slide } = useRow(products);
  // Products of the same kind stand together, in the order of the categories.
  const order = new Map(info.categories.map((category, index) => [category.id, index]));
  const sorted = [...products].sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99));

  const quantityOf = (productId: string) => basket.find((line) => line.productId === productId)?.quantity ?? 0;

  async function change(productId: string, next: number) {
    const added = next > quantityOf(productId);
    if (!(await onQuantity(productId, next)) || !added) return;
    // The first product also brings the basket's bar, which is drawn in the next frame.
    requestAnimationFrame(() => flyToBasket(document.querySelector<HTMLElement>(`#photo-${productId} .photo`)));
  }

  return (
    <section aria-labelledby="shelves-heading">
      <div className="aisle-head">
        <h2 id="shelves-heading" data-arrive="" tabIndex={-1}>
          {titleOf(criteria, info)}
        </h2>
        <p role="status">{products.length === 1 ? "1 product" : `${products.length} products`}</p>
        {more.before || more.after ? (
          <div className="row-arrows">
            <button type="button" aria-label="Earlier products" aria-disabled={!more.before} onClick={() => slide(-1)}>
              <Icon name="back" />
            </button>
            <button type="button" aria-label="More products" aria-disabled={!more.after} onClick={() => slide(1)}>
              <Icon name="next" />
            </button>
          </div>
        ) : null}
      </div>
      {products.length === 0 ? (
        <div className="nothing">
          <p>
            We have nothing with those words. Try a shorter one, or call us: <PhoneLink phone={info.facts.phone} />.
          </p>
          <button type="button" className="btn btn-dark" onClick={onEverything}>
            See everything
          </button>
        </div>
      ) : (
        <ul className="shelves" ref={row}>
          {sorted.map((product) => (
            <li key={product.id} className="product" data-reveal="up">
              <div className="product-photo" id={`photo-${product.id}`}>
                {product.requiresPrescription || !product.inStock ? (
                  <span className="photo-note">{product.inStock ? "Prescription" : "Out of stock"}</span>
                ) : null}
                <ProductPhoto product={product} />
              </div>
              <div className="product-words">
                <h3>{nameOf(product.name)}</h3>
                <p>{product.usedFor}</p>
                <p>
                  {product.pack}
                  {product.availability === "In stock" || !product.inStock ? null : <b> · {product.availability}</b>}
                </p>
                <div className="product-buy">
                  <p className="price">
                    <span className="visually-hidden">Price: </span>
                    {product.price.label}
                  </p>
                  {product.inStock ? (
                    <Quantity
                      name={product.name}
                      quantity={quantityOf(product.id)}
                      disabled={!ready}
                      onChange={(next) => void change(product.id, next)}
                    />
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="example-note">The products and their photos are examples, made for this demo.</p>
    </section>
  );
}
