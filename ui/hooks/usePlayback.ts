import type { PlayerRef } from "@remotion/player";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

export type Playback = ReturnType<typeof usePlayback>;

/** Controls for the video. The current frame is read separately with useFrame, so only what shows it redraws. */
export function usePlayback() {
  const [player, setPlayer] = useState<PlayerRef | null>(null);
  const [playing, setPlaying] = useState(false);
  const ref = useCallback((p: PlayerRef | null) => {
    setPlayer(p);
    p?.addEventListener("play", () => setPlaying(true));
    p?.addEventListener("pause", () => setPlaying(false));
    p?.addEventListener("ended", () => setPlaying(false));
  }, []);
  return useMemo(() => ({
    ref, player, playing,
    toggle: () => player?.toggle(),
    seek: (frame: number) => player?.seekTo(Math.max(0, Math.round(frame))),
    pause: () => player?.pause(),
    now: () => player?.getCurrentFrame() ?? 0,
  }), [ref, player, playing]);
}

/** `pick` lets a component redraw only when the part it cares about changes. */
export function useFrame<T extends number | boolean | string>(playback: Playback, pick: (frame: number) => T): T {
  const { player } = playback;
  const subscribe = useCallback((changed: () => void) => {
    player?.addEventListener("frameupdate", changed);
    return () => player?.removeEventListener("frameupdate", changed);
  }, [player]);
  return useSyncExternalStore(subscribe, () => pick(player?.getCurrentFrame() ?? 0));
}
