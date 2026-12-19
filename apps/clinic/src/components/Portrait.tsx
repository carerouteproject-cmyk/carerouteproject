/** A doctor's face in a soft circle, or their initials when there is no picture. */
import { initialsOf, picturesOf } from "./doctor-portraits";

/**
 * Draw a portrait. Decorative: the doctor's name is always written beside it.
 *
 * @param props.doctorId - The doctor's id in the catalog.
 * @param props.name - The doctor's full name, for the initials.
 */
export function Portrait({ doctorId, name }: { doctorId: string; name: string }) {
  const face = picturesOf(doctorId)?.face;
  return (
    <span className="portrait" aria-hidden="true">
      {face ? <img src={face.src} alt="" width={face.width} height={face.height} loading="lazy" /> : initialsOf(name)}
    </span>
  );
}
