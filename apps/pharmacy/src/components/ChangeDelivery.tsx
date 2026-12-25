"use client";
/** Moves a delivery to another day or window, with the same products and price. */
import { ChangeBooking } from "@careroute/agent-kit/change-booking";
import { DELIVERY_WINDOWS } from "@careroute/domain/pharmacy";

export function ChangeDelivery() {
  return (
    <ChangeBooking siteName="Riverbend Pharmacy" what="delivery" api="/api/orders/change" fields={["date", "deliveryWindow"]}>
      {(values, set) => (
        <>
          <label>
            Day
            <input type="date" value={values.date} onChange={(event) => set("date", event.target.value)} />
          </label>
          <label>
            Window
            <select value={values.deliveryWindow} onChange={(event) => set("deliveryWindow", event.target.value)}>
              {Object.entries(DELIVERY_WINDOWS).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </ChangeBooking>
  );
}
