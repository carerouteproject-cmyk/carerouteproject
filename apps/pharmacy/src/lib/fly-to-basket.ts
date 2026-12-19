/** The product's photo flies to the basket when it is added, to show where it went. */

/** Whether an element is on the screen now. */
function inView(element: Element | null): element is HTMLElement {
  const box = element?.getBoundingClientRect();
  return Boolean(box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight);
}

/**
 * Send a copy of a photo to the basket. It does nothing while animations are paused, and
 * when no basket is on the screen to fly to.
 *
 * @param photo - The photo on the product's card.
 */
export function flyToBasket(photo: HTMLElement | null): void {
  const still = document.documentElement.classList.contains("still") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const basket = document.querySelector(".basket-bar .basket-count");
  if (still || !photo || !inView(basket)) return;
  const from = photo.getBoundingClientRect();
  const to = basket.getBoundingClientRect();
  const copy = photo.cloneNode(true) as HTMLElement;
  copy.setAttribute("aria-hidden", "true");
  copy.classList.add("photo-flying");
  Object.assign(copy.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(copy);
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const flight = copy.animate(
    [
      { transform: "none", borderRadius: "22px" },
      { transform: `translate(${x * 0.45}px, ${y * 0.45 - 70}px) scale(0.5)`, borderRadius: "50%", opacity: 1, offset: 0.5 },
      { transform: `translate(${x}px, ${y}px) scale(0.07)`, borderRadius: "50%", opacity: 0.5 },
    ],
    { duration: 750, easing: "cubic-bezier(0.45, 0, 0.3, 1)" },
  );
  flight.onfinish = flight.oncancel = () => copy.remove();
}
