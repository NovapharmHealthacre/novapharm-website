/** Server-rendered and visible without hydration. Convert each sequence's
 * stagger to scroll distance so a quick scroll never leaves text waiting. */
export function Reveal({
  children,
  className = "",
  delay = 0,
  as: Element = "div",
  immediate = false,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "li";
  immediate?: boolean;
}) {
  const offset = Math.round(Math.min(.16, Math.max(0, delay)) * 100);
  return (
    <Element
      className={className}
      data-np-editorial={immediate ? undefined : ""}
      style={offset ? { animationRangeStart: `entry ${offset}%` } : undefined}
    >
      {children}
    </Element>
  );
}
