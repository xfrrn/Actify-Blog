import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { LocateFixed, Minus, Plus, Flag, Compass } from "lucide-react";
import type { Lake } from "@/lib/world/open/simulation";
import { distance, launch, type Land, type Point } from "@/lib/world/open/geography";
import { leg, portOfEntry, restriction } from "@/lib/world/open/bearing";
import { course, servicesFor } from "@/lib/world/open/shipping";
import { tracked, breadcrumb } from "@/lib/world/open/campaign";
import { deliveryGuide } from "@/lib/world/open/postoffice";
import { shiftPoint } from "@/lib/world/open/pilot";
import { focused, waypoint } from "@/lib/world/open/legends";
import { destination as visitor } from "@/lib/world/open/neighbors";
import { charted, type Option, type Panel } from "./visits";
import { Coast, Mark, North, Waters, Pier } from "./chart-art";
import { levels, labels, projection } from "./chart-layout";
import "./atlas.css";

type Props = { game: Lake; panel: Panel; choose: (a: Option) => void };

function voyage(g: Lake, land: Land) {
  const { s } = g;
  const port = portOfEntry(g, land);
  if (
    s.mail.shift ||
    s.mail.ride ||
    (!s.sailing && (port.key === s.port || (s.port === "snow" && port.key === "ai")))
  )
    return;
  const start = s.sailing
    ? s.at
    : s.port === "snow" || (!s.room && distance(s.at, s.boat) <= 48)
      ? s.boat
      : launch(g.land);
  const route = course(g.b, start, launch(port));
  return route.path.length ? route : undefined;
}

// The game is paused while the chart is open. Avoid re-evaluating quests,
// fog, and the ferry timetable for every pointer movement.
function chartSnapshot(g: Lake) {
  const { s, b } = g;
  const shift = shiftPoint(g),
    quest = tracked(g),
    tale = focused(g);
  const goal = shift
    ? shift.w.back
      ? shift.r.from
      : shift.r.to
    : s.goal ||
      deliveryGuide(g)?.land.key ||
      (tale && waypoint(g, tale).l.key) ||
      visitor(g)?.island ||
      (quest && !s.mail.quiet ? breadcrumb(g, quest).go.key : "");
  const lands = b.lands.filter(
    (l) => !l.wild || s.seen.includes(l.key) || l.key === goal || charted(g, l),
  );
  return { shift, goal, lands, services: servicesFor(s, b) };
}

export default function Atlas({ game: g, panel, choose }: Props) {
  const { s, b, t, position: here } = g;
  const { shift, goal, lands, services } = useMemo(() => chartSnapshot(g), [g]);
  const [pick, setPick] = useState("");
  const [view, setView] = useState<{ level: number; center?: Point }>({ level: 0 });
  const [size, setSize] = useState({ width: 620, height: 452 });
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; origin: Point; moved: boolean } | null>(
    null,
  );
  useLayoutEffect(() => {
    const el = frame.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);

  const selected = lands.find((l) => l.key === (pick || goal)) || (!s.sailing ? g.land : undefined);
  const action = selected && panel.options?.find((a) => a.landKey === selected.key);
  const { width, height } = size;
  const { project, scale, origin } = projection(lands, here, width, height, view.level, view.center);
  const meters = [5, 10, 20, 25, 50, 100, 200, 500, 1000].find((n) => n * scale * 4 >= 34) ?? 1000;
  const player = project(here);
  const afloat = project(s.boat);
  const route = useMemo(() => selected && voyage(g, selected), [g, selected]);
  const priority = (l: Land) =>
    l === selected ? 3 : l.key === goal ? 2 : s.seen.includes(l.key) ? 1 : 0;
  const ordered = [...lands].sort((a, b) => priority(b) - priority(a));
  const showBoat = !s.sailing && distance(afloat, player) > 20;
  const boxes = labels(
    ordered,
    (l) => g.name(l),
    here,
    project,
    scale,
    width,
    height,
    showBoat ? afloat : undefined,
  );
  const points = (path: Point[]) =>
    path
      .map((p) => {
        const { x, y } = project(p);
        return x + "," + y;
      })
      .join(" ");
  function zoom(level: number) {
    setView({ level, center: view.level ? origin : pick && selected ? selected : here });
  }
  function begin(e: PointerEvent<SVGSVGElement>) {
    drag.current = null;
    if (!view.level || !e.isPrimary || e.button !== 0) return;
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, origin, moved: false };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId || !e.buttons) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    setView({ level: view.level, center: { x: d.origin.x - dx / scale, y: d.origin.y - dy / scale } });
  }
  const small = width < 450;
  const visited = selected && s.seen.includes(selected.key);
  const local = !s.sailing && selected?.key === s.port;
  const status = !selected
    ? t("航行中", "Under way")
    : local
      ? t("你在这里", "You are here")
      : visited
        ? t("已到访", "Visited")
        : t("未到访", "Unvisited");
  const hint = shift
    ? shift.task.hint
    : s.mail.ride
      ? t("班船到站后再下船", "Disembark when the ferry arrives")
      : selected && !local
        ? restriction(g, selected) || leg(g, selected).hint
        : view.level
          ? t(
              "拖动海图查看附近，点定位键回到全湖。",
              "Drag to look around. Use the crosshair to reset.",
            )
          : panel.body;
  const step = shift && project(shift.place);
  const onDuty = !!s.mail.shift;
  const showButton = action && !action.disabled && !onDuty && s.goal !== action.landKey;
  return (
    <>
      <section className="o-chart-left">
        <div className="o-chart-frame" ref={frame}>
          <svg
            className="o-atlas"
            viewBox={`0 0 ${width} ${height}`}
            role="group"
            aria-label={t(
              "星落湖海图，选择岛屿预览航线",
              "Starfall Lake. Select an island to preview a route",
            )}
            data-zoom={view.level}
            onPointerDown={begin}
            onPointerMove={move}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onPointerUp={() => {
              if (drag.current && !drag.current.moved) drag.current = null;
            }}
          >
            <Waters />
            <g fill="#52b0ba" opacity=".18" pointerEvents="none">
              <path
                d={s.chart
                  .map((id) => {
                    const [x, y] = id.split("/").map(Number);
                    const p = project({ x: x * 128, y: y * 128 });
                    const r = Math.round((s.flags.scope ? 468 : 340) * scale);
                    return `M${p.x - r} ${p.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
                  })
                  .join("")}
              />
            </g>
            <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
              {b.routes.map((l) => (
                <polyline
                  key={l.from + "/" + l.to}
                  points={points(l.path)}
                  stroke="#79d9d3"
                  strokeDasharray="3 7"
                  strokeWidth="2"
                />
              ))}
              {services.map(({ id, path }) => (
                <polyline key={id} points={points(path.path)} stroke="#dfab80" strokeWidth="1.6" />
              ))}
              {route && (
                <g data-route={selected?.key}>
                  <polyline points={points(route.path)} stroke="#132641" strokeWidth="5" />
                  <polyline
                    points={points(route.path)}
                    stroke="#ffd284"
                    strokeWidth="3"
                    strokeDasharray="7 6"
                  />
                </g>
              )}
              {step && <circle cx={step.x} cy={step.y} r="10" stroke="#ffd284" strokeWidth="3" />}
            </g>
            <g stroke="#a7c7d5" strokeOpacity=".78" fill="none" pointerEvents="none">
              {lands.map((l) => {
                const box = boxes.get(l.key);
                const at = project(l);
                if (!box || (Math.abs(at.x - box.x) < 30 && Math.abs(at.y - box.y) < 54)) return null;
                return <path key={l.key} d={`M${at.x} ${at.y}L${box.x} ${box.y}`} />;
              })}
            </g>
            {ordered
              .slice()
              .reverse()
              .map((l) => {
                const { x, y } = project(l),
                  box = boxes.get(l.key);
                const active = l === selected,
                  focus = l.key === goal;
                const seen = s.seen.includes(l.key);
                const visible = x >= 0 && y >= 0 && x <= width && y <= height;
                const r = Math.max(Math.round(l.rx * scale), small ? 15 : 23);
                if (
                  Math.abs(x - width / 2) > width / 2 + r + 80 ||
                  Math.abs(y - height / 2) > height / 2 + r + 80
                )
                  return null;
                const preview = () => {
                  if (!onDuty) setPick(l.key);
                };
                return (
                  <g
                    key={l.key}
                    className="o-chart-island"
                    data-island={l.key}
                    data-focus={focus ? l.key : undefined}
                    role={onDuty ? "img" : "button"}
                    aria-label={g.name(l)}
                    aria-pressed={onDuty ? undefined : active}
                    tabIndex={visible && !onDuty ? 0 : -1}
                    onClick={(e) => {
                      if (!e.detail || !drag.current?.moved) preview();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        preview();
                      }
                    }}
                  >
                    <g transform={`translate(${x} ${y})`}>
                      <circle r={Math.max(21, r)} fill="transparent" />
                      <Coast land={l} scale={scale} seen={seen} />
                      <g transform={`translate(0 ${small ? 1 : 2})`}>
                        <Mark land={l} scale={small ? 1.65 : 2.5} />
                      </g>
                      <ellipse
                        className="o-chart-ring"
                        rx={r + 8}
                        ry={Math.max(small ? 23 : 35, l.ry * scale + 8)}
                        fill="none"
                        strokeDasharray="3 5"
                        strokeWidth="2"
                      />
                      {focus && (
                        <path
                          d="M0 0h11v7H0v8h-2V0Z"
                          transform={`translate(${small ? 12 : 19} ${small ? -25 : -37})`}
                          fill="#ffc267"
                          stroke="#522e48"
                          strokeWidth="1"
                        />
                      )}
                    </g>
                    {box && (
                      <g transform={`translate(${box.x} ${box.y})`}>
                        <rect
                          x={-box.w / 2}
                          y={-box.h / 2}
                          width={box.w}
                          height={box.h}
                          rx="5"
                          fill={active ? "#ffd699" : "#0e1b34"}
                          stroke={active ? "#ffedbf" : seen ? "#63cbbb" : "#5e7791"}
                        />
                        <text
                          textAnchor="middle"
                          dy=".34em"
                          fontWeight="600"
                          fontSize={small ? 12 : 14}
                          fill={active ? "#402940" : "#fff1d7"}
                        >
                          {box.title}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            {scale >= 0.37 &&
              lands
                .filter((l) => !l.wild && s.seen.includes(l.key))
                .map((l) => (
                  <Pier key={l.key} land={l} project={project} t={t} width={width} height={height} />
                ))}
            <g pointerEvents="none">
              {showBoat && (
                <g transform={`translate(${afloat.x} ${afloat.y + 6})`}>
                  <Mark scale={1.35} />
                </g>
              )}
              <g transform={`translate(${player.x} ${player.y})`} data-player="">
                <circle r="12" fill="#ff9267" opacity=".27" />
                <circle r="7" fill="#ff7859" stroke="#fff5bd" strokeWidth="2" />
                {s.sailing && (
                  <path
                    d="M16 0L8-4V4Z"
                    fill="#ffedb7"
                    transform={`rotate(${(s.heading * 180) / Math.PI})`}
                  />
                )}
              </g>
            </g>
            <North />
            <g transform={`translate(14 ${height - 10})`} pointerEvents="none" fill="#e6eade">
              <path
                d={`M0 -5V0H${meters * scale * 4}V-5`}
                fill="none"
                stroke="#bdcece"
                strokeWidth="1.5"
              />
              <text y="-7" fontSize="11">
                {meters} m
              </text>
            </g>
          </svg>
        </div>
        <div className="o-chart-controls">
          <div className="o-chart-legend">
            <span>{t("你", "You")}</span>
            <span>{t("商路", "Trade")}</span>
            {!!services.length && <span>{t("班船", "Ferry")}</span>}
          </div>
          <div className="o-chart-tools">
            <button
              aria-label={t("缩小", "Zoom out")}
              disabled={view.level === 0}
              onClick={() => zoom(view.level - 1)}
            >
              <Minus />
            </button>
            <button
              title={t("放大后可拖动海图", "Zoom in, then drag the chart")}
              aria-label={t("放大", "Zoom in")}
              disabled={view.level === levels.length - 1}
              onClick={() => zoom(view.level + 1)}
            >
              <Plus />
            </button>
            <button
              title={t("回到全湖", "Show full lake")}
              aria-label={t("回到全湖", "Show full lake")}
              onClick={() => setView({ level: 0 })}
            >
              <LocateFixed />
            </button>
          </div>
        </div>
        <div className="o-chart-foot">
          <div aria-live="polite">
            <strong>{selected ? g.name(selected) : t("星落湖", "Starfall Lake")}</strong>
            <small>
              {status}
              {route && !local && ` · ${t("航程约 ", "~")}${Math.round(route.length / 4)} m`}
            </small>
            <p>{hint}</p>
          </div>
          {showButton && (
            <button className="o-chart-pin" onClick={() => choose(action)}>
              <Flag />
              {t("标记方向", "Set bearing")}
            </button>
          )}
        </div>
      </section>
      <section className="o-chart-list">
        <h3>
          <Compass />
          {onDuty ? t("本次值班", "On duty") : t("目的地", "Destinations")}
        </h3>
        {onDuty && <p>{panel.body}</p>}
        {panel.options?.map((a, i) => {
          const l = a.landKey ? b.lookup.get(a.landKey) : undefined;
          return (
            <button
              key={i}
              className="o-choice"
              disabled={a.disabled}
              data-selected={!!l && l === selected}
              onClick={() => choose(a)}
            >
              {l && (
                <svg viewBox="-9 -17 18 18" aria-hidden="true">
                  <Mark land={l} />
                </svg>
              )}
              <span>
                {a.label}
                {l && l.items.length > 0 && (
                  <em>
                    {" "}
                    · {l.items.length}
                    {t(" 条内容", l.items.length === 1 ? " entry" : " entries")}
                  </em>
                )}
                {a.detail && <small>{a.detail}</small>}
              </span>
              {l && (
                <i
                  aria-label={
                    s.seen.includes(l.key) ? t("已到访", "Visited") : t("未到访", "Unvisited")
                  }
                >
                  {l.key === s.goal ? <Flag /> : s.seen.includes(l.key) ? "✦" : "◇"}
                </i>
              )}
            </button>
          );
        })}
      </section>
    </>
  );
}
