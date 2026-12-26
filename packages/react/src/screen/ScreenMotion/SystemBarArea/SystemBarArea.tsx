import type { CSSProperties } from "react";

interface SystemBarAreaProps {
  edge: "top" | "bottom";
  /** Undefined when the screen reserves no room at this edge. */
  height: string | undefined;
  color: string | undefined;
  position: CSSProperties["position"];
  display?: CSSProperties["display"];
}

/**
 * Two boxes, because the painted one is out of flow: it stays at the edge while
 * a screen that scrolls as a whole moves, and only the outer one can keep the
 * content clear of it.
 */
function SystemBarArea({ edge, height, color, position, display }: SystemBarAreaProps) {
  if (!height) return null;

  return (
    <div style={{ display, minHeight: height }}>
      <div
        style={{ position, [edge]: 0, width: "100%", minHeight: height, backgroundColor: color }}
      />
    </div>
  );
}

export default SystemBarArea;
