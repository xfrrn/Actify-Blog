import { useEffect, useRef } from "react";
import { rng } from "@/lib/world/engine";
import type { Land } from "@/lib/world/open/geography";
import { props, rect, oval, twinkle, ray, walker, gold, cream, ink, critter } from "./sprites";

// A print is redrawn from its island and the season of that trip. No canvas
// is retained by the journal, and the paintings are never put into the save.
export function Postcard({ land, day }: { land: Land; day: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const season = land.key === "snow" ? 3 : Math.floor((day - 1) / 3) % 4;
    const rand = rng(land.style ^ day),
      prop = props(),
      x = rand() > 0.5 ? 59 : 209;
    const stop = ["#ffaf90", "#da92b2", "#d58c78", "#8ab4cb"][season];
    const sky = g.createLinearGradient(0, 0, 0, 87);
    sky.addColorStop(0, ink);
    sky.addColorStop(0.46, "#51538b");
    sky.addColorStop(1, stop);
    g.imageSmoothingEnabled = false;
    rect(g, 0, 0, 268, 122, sky);
    for (let i = 0; i < 76; i++) rect(g, rand() * 268, rand() * 65, 1, 1, cream);
    for (let i = 0; i < 6; i++) twinkle(g, rand() * 268, rand() * 48, gold, 1 + (i % 2));
    ray(g, x, 39, 42, "#ffca89");
    oval(g, x, 39, 14, 14, "#ffe8b4");
    for (let i = 0; i < 268; i += 2) {
      const y = 73 + Math.sin(i * 0.056) * 6 + Math.sin(i * 0.15) * 3;
      rect(g, i, y, 2, 30, "#53466b");
      rect(g, i, y + 4 + rand() * 8, 2, 24, "#322f52");
    }
    rect(g, 0, 86, 268, 36, "#273757");
    for (let i = 0; i < 96; i++) rect(g, rand() * 268, 86 + rand() * 36, rand() * 12, 1, "#395378");
    for (let i = 0; i < 20; i++) rect(g, x - 14 + rand() * 16, 86 + rand() * 32, rand() * 15, 1, stop);
    const center = 268 - x;
    oval(g, center, 87, 83, 8, ink);
    oval(g, center, 83, 74, 6, season === 3 ? "#bee8ed" : "#486364");
    g.save();
    g.translate(center, 84);
    g.scale(0.65, 0.65);
    for (let i = 0; i < 9; i++) prop(g, "pine", Math.round(rand() * 188 - 94), -4, land.style + i, season);
    const k = !land.wild
      ? land.zone
      : ({ haven: "home", mist: "seo", ruin: "ai", reef: "gem" } as Record<string, string>)[land.key] ||
        "tree";
    prop(g, k, 0, 0, land.style, season, true);
    for (let i = -1; i <= 1; i++) prop(g, "lamp", i * 36, 2, i + 3, season);
    g.restore();
    const a = x < 134 ? 17 : 187;
    rect(g, a, 105, 66, 4, ink);
    rect(g, a, 105, 66, 1, "#935249");
    for (const j of [a + 10, a + 35, a + 55]) rect(g, j, 107, 4, 14, ink);
    walker(g, a + 23, 104, Math.PI, 0, "#b28db9", true);
    rect(g, a + 17, 86, 12, 3, cream);
    rect(g, a + 14, 89, 18, 1, gold);
    walker(g, a + 41, 104, 0, 0, "#dc8561", true);
    if (land.key === "marsh" || land.key === "home" || land.key === "snow")
      critter(g, 131, 107, land.key, 0);
  }, [land, day]);
  return (
    <canvas className="o-print" ref={ref} width={268} height={122} role="img" aria-label={land.name} />
  );
}
