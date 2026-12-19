/**
 * A product's photo. The packs were photographed (with AI) with blank labels, and the
 * pharmacy's own label is printed on them here, so one photo serves every product that
 * comes in the same pack. A product without a photo shows its category's icon.
 */
import { Icon } from "@careroute/agent-kit/icon";
import { CATEGORIES } from "@/lib/categories";
import type { PublicProduct } from "@/server/pharmacy-types";
import boxClay from "./photos/box-clay.webp";
import boxOchre from "./photos/box-ochre.webp";
import boxOlive from "./photos/box-olive.webp";
import boxPlum from "./photos/box-plum.webp";
import boxSlate from "./photos/box-slate.webp";
import boxTeal from "./photos/box-teal.webp";
import dropsBlue from "./photos/drops-blue.webp";
import dropsPlum from "./photos/drops-plum.webp";
import jar from "./photos/jar.webp";
import monitor from "./photos/monitor.webp";
import organizer from "./photos/organizer.webp";
import tube from "./photos/tube.webp";

/** A photo and its kind: globals.css says where each kind's label goes. A "thing" has none. */
interface Photo {
  kind: "box" | "jar" | "tube" | "drops" | "thing";
  image: typeof jar;
}

/** The photo for each kind of pack, by how the product's "pack" ends. */
const BY_PACK: Array<[string, Photo]> = [
  ["tablets", { kind: "box", image: boxOlive }],
  ["sachets", { kind: "box", image: boxTeal }],
  ["capsules", { kind: "jar", image: jar }],
  ["tube", { kind: "tube", image: tube }],
  ["ml bottle", { kind: "drops", image: dropsBlue }],
];

/** Products with a photo of their own, or their pack in another color to tell them apart. */
const BY_PRODUCT: Record<string, Photo> = {
  "ibuprofen-200": { kind: "box", image: boxClay },
  "loratadine-10": { kind: "box", image: boxOchre },
  "atorvastatin-20": { kind: "box", image: boxPlum },
  "amlodipine-5": { kind: "box", image: boxSlate },
  "latanoprost-drops": { kind: "drops", image: dropsPlum },
  "bp-monitor": { kind: "thing", image: monitor },
  "pill-organizer": { kind: "thing", image: organizer },
};

/** The photo with its label. It is decorative: the same words are always beside it. */
export function ProductPhoto({ product }: { product: PublicProduct }) {
  const photo = BY_PRODUCT[product.id] ?? BY_PACK.find(([ending]) => product.pack.endsWith(ending))?.[1];
  if (!photo) {
    return (
      <span className="photo photo-none" aria-hidden="true">
        <Icon name={CATEGORIES[product.category]?.icon ?? "pill"} />
      </span>
    );
  }
  // The strength has its own line: "Paracetamol", "500 mg".
  const [, name, strength] = /^(.*?)\s+(\d[\d.,]*\s*\S+)$/.exec(product.name) ?? ["", product.name, ""];
  return (
    <span className={`photo photo-${photo.kind}`} aria-hidden="true">
      <img src={photo.image.src} width={photo.image.width} height={photo.image.height} alt="" />
      {photo.kind === "thing" ? null : (
        <span className="photo-label">
          <i>Riverbend Pharmacy</i>
          <b>{name}</b>
          <span>{strength}</span>
          <em>{product.pack}</em>
        </span>
      )}
    </span>
  );
}
