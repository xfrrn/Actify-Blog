import { useCallback, useEffect, useRef, useState } from "react";
import { createLakeSound, type LakeCue } from "./sound";

type Player = ReturnType<typeof createLakeSound>;
type Mix = Parameters<typeof createLakeSound>[0];

export function useLakeAudio(
  { time, season, weather, volume, melody }: Mix,
  allowed: boolean,
) {
  const ref = useRef<Player | null>(null);
  const wanted = useRef(false);
  const inView = useRef(false);
  const [sound, setSound] = useState(false);
  const [error, setError] = useState(false);
  const view = useCallback((visible: boolean) => {
    inView.current = visible;
    ref.current?.quiet(!visible);
  }, []);
  const cue = useCallback(
    (event: LakeCue, pan?: number) => ref.current?.cue(event, pan),
    [],
  );
  const resume = useCallback(() => {
    const player = ref.current;
    if (!player || !wanted.current) return;
    void player.start().catch(() => {
      if (ref.current !== player || !wanted.current || document.hidden) return;
      player.stop(true);
      ref.current = null;
      wanted.current = false;
      setSound(false);
      setError(true);
    });
  }, []);
  useEffect(() => {
    ref.current?.update({ time, season, weather, volume, melody });
  }, [time, season, weather, volume, melody]);

  useEffect(() => {
    if (!allowed) return;
    const suspend = () => ref.current?.stop();
    const restore = () => {
      if (!document.hidden) resume();
    };
    const sync = () => (document.hidden ? suspend() : restore());
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", restore);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", restore);
      ref.current?.stop(true);
      ref.current = null;
      wanted.current = false;
    };
  }, [allowed, resume]);

  function toggle() {
    if (!allowed) return;
    setError(false);
    if (wanted.current) {
      wanted.current = false;
      ref.current?.stop();
      setSound(false);
      return;
    }
    try {
      ref.current ??= createLakeSound({
        time,
        season,
        weather,
        volume,
        melody,
      });
      ref.current.quiet(!inView.current);
      wanted.current = true;
      setSound(true);
      resume();
    } catch {
      setError(true);
    }
  }
  return { sound, error, toggle, view, cue };
}
