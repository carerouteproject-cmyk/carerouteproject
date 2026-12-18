/**
 * A decorative sound wave.
 *
 * @param props.bars - How many bars to draw.
 */
export function Wave({ bars }: { bars: number }) {
  return (
    <span className="wave" aria-hidden="true">
      {Array.from({ length: bars }, (_, index) => (
        <i key={index} style={{ animationDelay: `${-((index * 37) % 110) / 50}s`, animationDuration: `${0.7 + ((index * 13) % 7) / 10}s` }} />
      ))}
    </span>
  );
}
