/** Each category's icon and, when its name is long, a shorter one for its button. */
import type { IconName } from "@careroute/agent-kit/icon";

export const CATEGORIES: Record<string, { icon: IconName; short?: string }> = {
  "pain-relief": { icon: "pill" },
  allergy: { icon: "flower" },
  "eye-care": { icon: "eye" },
  heart: { icon: "heart", short: "Heart" },
  digestive: { icon: "glass", short: "Digestive" },
  vitamins: { icon: "sun" },
  devices: { icon: "gauge", short: "Devices and aids" },
};
