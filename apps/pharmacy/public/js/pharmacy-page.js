// The pharmacy page object: the single source of page state and operations.
//
// Three callers share this one module instance, as the agentify-website skill requires:
//   - the React page (src/components), which imports it by URL and subscribes to it;
//   - site-actions.js, which wraps its operations as website_* tools for the assistant;
//   - site.js, which asks it for the confirmation dialog's details.
// They must all import it by the same URL (/js/pharmacy-page.js, no ?v= query).
//
// The basket lives here, so the visitor and the assistant fill the same one. Business
// rules (stock, prices, schedules) run on the server (@careroute/domain/pharmacy).

import { PharmacyApi } from "./pharmacy-api.js";
import { pickOrderRequest, todayInfo } from "./order-schema.js";

/** Most packs of one product per order (mirrors the domain rule). */
const MAX_QUANTITY = 5;

/** Most different products per order (mirrors the domain rule). */
const MAX_LINES = 10;

/** Where the basket is kept in the visitor's browser: product ids and quantities only. */
const BASKET_KEY = "careroute.basket.v1";

/** How long a basket is kept, like the conversation that filled it: a week. */
const KEEP_FOR = 7 * 24 * 60 * 60 * 1000;

/**
 * Holds what the page shows and the operations that change it.
 */
export class PharmacyPage {
  /**
   * @param {object} info - Facts, categories, zones and delivery rules.
   */
  constructor(info) {
    this.info = info;
    this.version = 0;
    /** The results panel: the last search shown on the page. */
    this.results = { criteria: null, products: [] };
    /** The basket: one line per product, with what the page shows for it. */
    this.basket = [];
    /** The visitor's last order on this page (their own receipt only). */
    this.lastOrder = null;
    this.listeners = new Set();
    this.snapshot = this.buildSnapshot();
  }

  // ---------------------------------------------------------------- state for React

  /** Subscribe to changes (React's useSyncExternalStore contract). */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** The current immutable snapshot. */
  getSnapshot() {
    return this.snapshot;
  }

  /** Record a visible change: bump the version, rebuild the snapshot, notify React. */
  changed() {
    this.keepBasket();
    this.version += 1;
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Remember the basket, so closing the page by accident does not empty it. */
  keepBasket() {
    if (this.partnerOrder) {
      // A partner's order is not the visitor's own basket: leave the saved one alone.
      return;
    }
    try {
      if (this.basket.length) {
        localStorage.setItem(BASKET_KEY, JSON.stringify({ savedAt: Date.now(), items: this.basketItems() }));
      } else {
        localStorage.removeItem(BASKET_KEY);
      }
    } catch {
      // The basket lasts for this visit.
    }
  }

  /**
   * Bring back the basket of the last visit. Each product is read again from the pharmacy,
   * so its price is today's and what has run out stays out.
   */
  async restoreBasket() {
    if (this.partnerOrder) {
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(BASKET_KEY) ?? "null");
      if (!saved || !(Date.now() - saved.savedAt < KEEP_FOR)) {
        return;
      }
      const found = await PharmacyApi.searchProducts({ ids: saved.items.map((item) => item.productId) });
      if (this.partnerOrder) {
        // A partner's order started meanwhile: its basket holds only what it asked for.
        return;
      }
      const lines = [];
      for (const { productId, quantity } of saved.items) {
        const product = (found.products ?? []).find((item) => item.id === productId);
        // What the visitor has added meanwhile wins.
        const added = this.basket.some((line) => line.productId === productId);
        if (product?.inStock && !added && Number.isInteger(quantity) && quantity > 0 && quantity <= MAX_QUANTITY) {
          lines.push(PharmacyPage.lineOf(product, quantity));
        }
      }
      this.basket = [...lines, ...this.basket].slice(0, MAX_LINES);
      this.changed();
    } catch (error) {
      console.error("Could not bring the basket back", error);
    }
  }

  /** Build a fresh, frozen view of the page state. */
  buildSnapshot() {
    return Object.freeze({ version: this.version, info: this.info, results: this.results, basket: this.basket, lastOrder: this.lastOrder });
  }

  // ---------------------------------------------------------------- state for agents

  /** The page state as plain JSON for the assistant, computed on every call. */
  getState() {
    return {
      today: todayInfo(),
      pharmacy: { ...this.info.facts },
      categories: this.info.categories.map((item) => ({ ...item })),
      zones: this.info.zones.map((zone) => ({ ...zone })),
      deliveryWindows: this.info.deliveryWindows.map((window) => ({ ...window })),
      deliveryFee: { ...this.info.deliveryFee },
      freeDeliveryFrom: { ...this.info.freeDeliveryFrom },
      resultsOnPage: structuredClone(this.results),
      basket: structuredClone(this.basket),
      yourLastOrder: this.lastOrder ? structuredClone(this.lastOrder) : null,
      version: this.version,
    };
  }

  /** Category ids, for action schemas. */
  categoryIds() {
    return this.info.categories.map((item) => item.id);
  }

  /** The basket as order items. */
  basketItems() {
    return this.basket.map((line) => ({ productId: line.productId, quantity: line.quantity }));
  }

  // ---------------------------------------------------------------- operations

  /**
   * Find products. Reads only.
   *
   * @param {{query?: string, category?: string}} search
   */
  findProducts(search) {
    return PharmacyApi.searchProducts(PharmacyPage.cleanSearch(search));
  }

  /**
   * Find products and show them in the page's results panel.
   *
   * @param {{query?: string, category?: string}} search
   */
  async showProducts(search) {
    const criteria = PharmacyPage.cleanSearch(search);
    // Only the last search counts: an earlier one may answer later.
    const turn = (this.searches = (this.searches ?? 0) + 1);
    const result = await PharmacyApi.searchProducts(criteria);
    if (turn !== this.searches) {
      return { ...result, version: this.version };
    }
    this.results = { criteria, products: result.products ?? [] };
    this.changed();
    return { ...result, version: this.version };
  }

  /**
   * Set how many packs of a product are in the basket; 0 removes it. The product must
   * have been found by a search, so the basket shows its real name and price.
   *
   * @param {{productId: string, quantity: number}} change
   * @returns {Promise<object>} {ok: true, basket, version} or a refusal.
   */
  async setBasketItem({ productId, quantity }) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
      return { ok: false, reason: `The quantity must be a whole number from 0 to ${MAX_QUANTITY}.`, field: "quantity" };
    }
    const existing = this.basket.find((line) => line.productId === productId);
    if (quantity === 0) {
      this.basket = this.basket.filter((line) => line.productId !== productId);
    } else if (existing) {
      this.basket = this.basket.map((line) => (line.productId === productId ? { ...line, quantity } : line));
    } else {
      if (this.basket.length >= MAX_LINES) {
        return { ok: false, reason: `An order can have at most ${MAX_LINES} different products.`, field: "productId" };
      }
      const product = await this.lookup(productId);
      if (!product) {
        return { ok: false, reason: `There is no product with id "${productId}". Search the medicines again.`, field: "productId" };
      }
      if (!product.inStock) {
        return { ok: false, reason: `${product.name} is out of stock.`, field: "productId" };
      }
      // The same product may have been added while the lookup ran: replace it, never repeat it.
      const others = this.basket.filter((line) => line.productId !== productId);
      this.basket = [...others, PharmacyPage.lineOf(product, quantity)];
    }
    this.changed();
    return { ok: true, basket: structuredClone(this.basket), version: this.version };
  }

  /**
   * Fill the basket with a partner site's order, in this page's booking window: only
   * those products, and the visitor's own saved basket stays as it was.
   *
   * @param {Array<{productId: string, quantity: number}>} items
   * @returns {Promise<object>} {ok: true} or the first refusal.
   */
  async startPartnerOrder(items) {
    this.partnerOrder = true;
    this.basket = [];
    for (const item of items) {
      const result = await this.setBasketItem(item);
      if (!result.ok) {
        return result;
      }
    }
    return { ok: true };
  }

  /**
   * Price and schedule an order. Reads only.
   *
   * @param {object} request - items, fulfillment, date, deliveryZone, deliveryWindow.
   */
  quote(request) {
    return PharmacyApi.quote(pickOrderRequest(request));
  }

  /**
   * The read-only check an irreversible order runs first. Changes nothing.
   *
   * @param {object} order - The request plus fullName, phone, address, note.
   */
  checkOrder(order) {
    // A read with no personal data, so nothing is sent before the visitor answers; the
    // order checks the name, phone and address.
    return PharmacyApi.quote(pickOrderRequest(order));
  }

  /**
   * Place an order and show the receipt on the page. Ordered products leave the basket.
   *
   * @param {object} order - As for checkOrder.
   */
  async placeOrder(order) {
    const result = await PharmacyApi.placeOrder(PharmacyPage.normalizeOrder(order));
    if (result.ok) {
      const ordered = new Set(order.items.map((item) => item.productId));
      this.lastOrder = result.receipt;
      this.basket = this.basket.filter((line) => !ordered.has(line.productId));
      this.changed();
    }
    return result;
  }

  // ---------------------------------------------------------------- helpers

  /**
   * Find one product's public details, from the page's results or the API.
   *
   * @param {string} productId - The product id.
   */
  async lookup(productId) {
    const shown = this.results.products.find((product) => product.id === productId);
    if (shown) {
      return shown;
    }
    const found = await PharmacyApi.searchProducts({ ids: [productId] });
    return (found.products ?? []).find((product) => product.id === productId) ?? null;
  }

  /** A basket line: what the page shows for a product, and how many packs. */
  static lineOf(product, quantity) {
    return { productId: product.id, name: product.name, price: product.price, requiresPrescription: product.requiresPrescription, quantity };
  }

  /** Keep only the search fields, without empty values. */
  static cleanSearch(search) {
    const clean = {};
    if (search?.query?.trim()) {
      clean.query = search.query.trim();
    }
    if (search?.category) {
      clean.category = search.category;
    }
    return clean;
  }

  /** The order's request fields plus the visitor's details. */
  static normalizeOrder(order) {
    return {
      ...pickOrderRequest(order),
      fullName: order.fullName ?? "",
      phone: order.phone ?? "",
      address: order.address ?? "",
      note: order.note ?? "",
    };
  }
}

/**
 * Holder of the single page object, as the skill's templates expect (`App.page`).
 */
export class App {
  /** @type {PharmacyPage | null} */
  static instance = null;

  /** @type {Promise<PharmacyPage> | null} */
  static loading = null;

  /** The page object. Throws if read before ready() resolved. */
  static get page() {
    if (!App.instance) {
      throw new Error("The pharmacy page object is not ready yet.");
    }
    return App.instance;
  }

  /**
   * Create the page object once, from the info the server rendered or from the API.
   *
   * @param {object} [info] - The info the server component passed to the page.
   */
  static ready(info) {
    if (App.instance) {
      return Promise.resolve(App.instance);
    }
    if (!App.loading) {
      App.loading = (info ? Promise.resolve(info) : PharmacyApi.info()).then((loaded) => {
        App.instance = new PharmacyPage(loaded);
        // The page does not wait for it.
        void App.instance.restoreBasket();
        return App.instance;
      });
    }
    return App.loading;
  }
}
