/**
 * How many packs of a product are in the basket. It starts as one "Add" button, which
 * stays as the "+" afterwards, so the keyboard never loses its place.
 */
import { Icon } from "@careroute/agent-kit/icon";

/** Most packs of one product per order (mirrors the domain rule). */
const MOST = 5;

interface Props {
  /** The product's name, for screen readers. */
  name: string;
  quantity: number;
  disabled?: boolean;
  onChange: (quantity: number) => void;
}

export function Quantity({ name, quantity, disabled = false, onChange }: Props) {
  const empty = quantity === 0;
  return (
    <div className={empty ? "quantity is-empty" : "quantity"} role="group" aria-label={`Packs of ${name}`}>
      {empty ? null : (
        <button key="less" type="button" disabled={disabled} aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`} onClick={() => onChange(quantity - 1)}>
          <Icon name="minus" />
        </button>
      )}
      {empty ? null : <output key="count">{quantity}</output>}
      <button
        key="more"
        type="button"
        disabled={disabled || quantity >= MOST}
        aria-label={empty ? `Add ${name}` : `One more ${name}`}
        onClick={() => onChange(quantity + 1)}
      >
        <Icon name="plus" />
        {empty ? "Add" : null}
      </button>
    </div>
  );
}
