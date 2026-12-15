import { hasPass } from "./campaign.ts";
import { distance, dock, door, landing, launch, point, type Land, type Point } from "./geography.ts";
import type { Lake } from "./simulation.ts";

export function direction(g: Lake, p: Point, to: Point) {
  const sector = (Math.round((Math.atan2(to.y - p.y, to.x - p.x) * 4) / Math.PI) + 8) % 8;
  return g.t(
    ["东", "东南", "南", "西南", "西", "西北", "北", "东北"][sector],
    ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][sector],
  );
}

// The cape has no navigable beach. All charts and bearings use the same port of entry.
export function portOfEntry(g: Lake, land: Land) {
  return land.wild === "snow" ? g.b.lookup.get("ai")! : land;
}

export function restriction(g: Lake, land: Land) {
  const { t, s } = g;
  if (land.wild === "snow" && !g.c.winter)
    return t("冬天从观星台北面过冰桥", "Cross the ice north of Star Point in winter");
  if (land.wild === "moon" && !hasPass(s))
    return t("先取得萤灯才能靠岸", "Bring a firefly lamp to land");
  if (land.wild === "haven" && !s.mail.pages.sight)
    return t("先在观星台辨认航道", "Chart the passage at Star Point first");
}

// Manual bearings are evaluated in the current coordinate space (cabin / land / lake).
// The HUD, gold arrow and chart preview must agree, including after a beach landing.
export function leg(g: Lake, land: Land) {
  const { s, t } = g;
  const port = portOfEntry(g, land);
  const locked = restriction(g, land);
  if (s.sailing) {
    const here = landing(g.b, s.at, hasPass(s), !!s.mail.pages.sight);
    if (here?.l === port)
      return {
        pos: here.foot,
        hint:
          port === land
            ? t("可以靠岸了", "Ready to land")
            : t("先在观星台靠岸", "Land at Star Point first"),
        ready: true,
      };
    const pos = launch(port);
    const hint =
      locked ||
      (port !== land
        ? t("先到观星台", "Sail to Star Point")
        : t("沿金色航线航行", "Follow the gold route"));
    return { pos, hint };
  }
  if (s.room) return { pos: point(0, 61), hint: t("向下走出门", "Walk south to exit") };
  if (s.port === land.key)
    return { pos: land.wild ? land : door(land), hint: t("已在岛上", "On this island") };
  if (s.port === "snow")
    return {
      pos: portOfEntry(g, g.land),
      hint: t("往南过冰桥，返回观星台", "Cross south to Star Point"),
    };
  if (port.key === s.port)
    return {
      pos: locked ? door(port) : land,
      hint: locked || t("绕到观星台背后，向北过冰桥", "Go behind Star Point and cross north"),
    };
  const nearby = distance(s.at, s.boat) <= 48;
  const pos = nearby ? s.boat : dock(g.land);
  const atPier = nearby || distance(s.at, point(pos.x, pos.y - 7)) <= 27;
  return {
    pos,
    hint:
      locked ||
      (atPier
        ? t("登船出发", "Board your boat")
        : t("向", "Head ") + direction(g, s.at, pos) + t("走到栈桥", " to the pier")),
    ready: atPier,
  };
}
