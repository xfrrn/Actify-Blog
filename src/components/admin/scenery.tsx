"use client";
import { useEffect, useRef, useState } from "react";
import { World } from "@/components/lake/world";
import type { SiteSettings } from "@/lib/site-config";
export function Scenery({
  scene,
  lit = false,
}: {
  scene?: SiteSettings["scene"];
  lit?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function settings() {
      const d = new Date(),
        h = d.getHours();
      const time = scene?.time ?? 4,
        season = scene?.season ?? 4;
      return {
        time: lit
          ? 3
          : time === 4
            ? h < 5 || h >= 19
              ? 3
              : h < 8
                ? 0
                : h < 17
                  ? 1
                  : 2
            : time,
        season:
          season === 4 ? Math.floor(((d.getMonth() + 10) % 12) / 3) : season,
        weather: scene?.weather ?? 0,
        paused: reduced.matches,
        light: false,
      };
    }
    const effect = World.mount(canvas, settings());
    const refresh = () => effect.update(settings());
    const timer = setInterval(refresh, 60000);
    reduced.addEventListener("change", refresh);
    return () => {
      clearInterval(timer);
      reduced.removeEventListener("change", refresh);
      effect.destroy();
    };
  }, [scene, lit]);
  return <canvas ref={ref} className="studio-scene" aria-hidden="true" />;
}
export function IconTile({ i }: { i: number }) {
  return (
    <i
      className="lake-tile"
      style={{ backgroundPosition: i * 25 + "% 0" }}
      aria-hidden
    />
  );
}
export function Published() {
  const [lit, show] = useState(false);
  useEffect(() => {
    let id: number;
    function on() {
      show(true);
      clearTimeout(id);
      id = window.setTimeout(() => show(false), 3000);
    }
    window.addEventListener("studio-publish", on);
    return () => {
      clearTimeout(id);
      window.removeEventListener("studio-publish", on);
    };
  }, []);
  return lit ? (
    <div role="status" className="publish-light">
      <Scenery lit />
      <span>✦　已发布，小屋亮灯了</span>
    </div>
  ) : null;
}
