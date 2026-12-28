import { useEffect, type RefObject } from "react";
import { useEditorContext } from "@/hooks/useEditor";
import { useFrame } from "@/hooks/usePlayback";

/** Where you are in the video. Keeps itself in view while playing. */
export const RibbonMarker = ({ scale, pad, scroller }: { scale: number; pad: number; scroller: RefObject<HTMLDivElement | null> }) => {
  const { plan, playback } = useEditorContext();
  const x = pad + (useFrame(playback, (f) => f) / plan.fps) * scale;
  useEffect(() => {
    const el = scroller.current;
    if (el && playback.playing && (x > el.scrollLeft + el.clientWidth * 0.85 || x < el.scrollLeft)) el.scrollTo({ left: x - el.clientWidth * 0.2, behavior: "smooth" });
  }, [x, playback.playing, scroller]);
  return (
    <div className="pointer-events-none absolute bottom-2 left-0 top-1 z-20 w-[3px] -translate-x-1/2 rounded-full bg-now shadow-[0_0_0_1.5px_var(--card)]" style={{ transform: `translateX(${x - 1.5}px)` }}>
      <i className="absolute -left-[5px] top-0 h-4 w-[13px] rounded-[5px] bg-now" />
    </div>
  );
};
