/** A doctor's portrait in a soft circle, or their initials when there is no picture. */
import { portraitOf } from "./doctor-portraits";

/**
 * Draw a portrait. Decorative: the doctor's name is always written beside it.
 *
 * @param props.doctorId - The doctor's id in the catalog.
 * @param props.name - The doctor's full name, for the initials.
 */
export function Portrait({ doctorId, name }: { doctorId: string; name: string }) {
  const picture = portraitOf(doctorId);
  return (
    <span className="portrait" aria-hidden="true">
      {picture ? (
        <img src={picture} alt="" width={400} height={400} loading="lazy" />
      ) : (
        name
          .replace(/^Dr\.\s*/, "")
          .split(" ")
          .map((word) => word[0])
          .join("")
      )}
    </span>
  );
}
