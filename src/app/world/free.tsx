"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Map as Chart,
  BookOpen,
  Backpack,
  Settings2,
  House,
  Cloud,
  SunMoon,
  Compass,
  X,
  ArrowUpRight,
  ChevronsLeftRight,
  Hand,
} from "lucide-react";
import type { PublicEntry } from "@/lib/world/engine";
import { text } from "@/lib/world/open/climate";
import { type Lake } from "@/lib/world/open/simulation";
import { connect, type HUD, type Controls, type Action } from "./driver";
import { type Panel, charted } from "./visits";
import { servicesFor } from "@/lib/world/open/shipping";
import { tracked, destination } from "@/lib/world/open/campaign";
import { deliveryGuide } from "@/lib/world/open/postoffice";
import { shiftPoint } from "@/lib/world/open/pilot";
import { type Speaker } from "@/lib/world/open/script";
import { hash } from "@/lib/world/engine";
import { Postcard } from "./postcard";
function Portrait({ person }: { person: Speaker }) {
  const n = hash(person);
  const hue = ["#df7050", "#79b8a2", "#7ca1e5", "#b990d8", "#dd9562", "#e194ad"][n % 6];
  const silver = person === "lan" || person === "old" || person === "lin";
  const hair = silver ? "#f6dcb3" : ["#483456", "#894145", "#7e5137"][n % 3];
  return (
    <svg className="o-face" viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden>
      <rect width="32" height="32" fill="#303954" />
      <path fill="#444269" d="M0 18h6v-6h3v6h7v-4h7v-4h3v7h6v15H0z" />
      <path fill="#ffde93" d="M3 4h1v1H3zM27 11h2v1h-2zM23 3h1v2h-1zM5 17h1v2H5z" />
      {["hand", "notice", "voice"].includes(person) ? (
        <>
          <path fill="#17182e" d="M4 11h24v16H4z" />
          <path fill="#fff0c0" d="M5 10h22v15H5z" />
          <path fill="#dd9363" d="M5 10h22v2h-3v2h-3v2h-3v2h-4v-2h-3v-2H8v-2H5z" />
          <path fill="#d45548" d="M14 15h5v5h-5z" />
        </>
      ) : (
        <>
          <path fill="#151830" d="M6 12h20v10h-3v3h4v3h2v4H3v-4h2v-3h4v-3H6z" />
          <path fill={hue} d="M5 32v-4h3v-2h16v2h3v4z" />
          <path fill={hair} d="M7 12h18v11H7z" />
          <path fill="#ffd194" d="M10 13h12v10H10zM12 23h8v2h-8z" />
          <path fill="#2d2436" d="M11 16h2v3h-2zM19 16h2v3h-2zM15 21h2v1h-2z" />
          <path fill="#f49171" d="M10 19h3v1h-3zM19 19h3v1h-3z" />
          {silver && person !== "lin" && <path fill={hair} d="M10 21h3v2h6v-2h3v4h-3v2h-6v-2h-3z" />}
          <path fill={hue} d="M6 11h2V8h3V6h10v2h3v3h2v3H6z" />
          <path fill="#ffd586" d="M6 12h20v2H6zM8 25h14v2H8zM20 27h3v5h-3z" />
          {!!(n % 2) && <path fill={hair} d="M6 14h4v10H8v3H6zM21 14h5v9h-3v-6h-2z" />}
        </>
      )}
    </svg>
  );
}

function Atlas({ game: g }: { game: Lake }) {
  const { s, b, position: p } = g;
  const q = tracked(g);
  const shift = shiftPoint(g);
  const objective = shift
    ? shift.w.back
      ? shift.r.from
      : shift.r.to
    : s.goal || deliveryGuide(g)?.land.key || (q && !s.mail.quiet ? destination(q) : "");
  const radius = b.bounds,
    halfY = Math.max(radius * 0.78, Math.abs(p.y) + 128, ...b.lands.map((i) => Math.abs(i.y) + 300));
  return (
    <svg
      className="o-atlas"
      viewBox={[-radius, -halfY, 2 * radius, 2 * halfY].join(" ")}
      aria-label={g.t("探索记录", "Charted waters")}
    >
      <defs>
        <mask id="visited">
          {s.chart.map((id) => {
            const [x, y] = id.split("/").map(Number);
            return <circle key={id} cx={x * 128} cy={y * 128} r={s.flags.scope ? 468 : 340} fill="white" />;
          })}
        </mask>
      </defs>
      <rect
        x={-radius}
        y={-radius}
        width={2 * radius}
        height={2 * radius}
        fill="#284962"
        mask="url(#visited)"
      />
      {b.routes.map((l) => (
        <polyline
          key={l.from + "/" + l.to}
          points={l.path.map((a) => a.x + "," + a.y).join(" ")}
          fill="none"
          stroke="#71cbca"
          strokeWidth={radius * 0.008}
          strokeDasharray={radius * 0.02}
        />
      ))}
      {servicesFor(s, b).map(({ id, path }) => (
        <polyline
          key={id}
          points={path.path.map((a) => a.x + "," + a.y).join(" ")}
          fill="none"
          stroke="#e4ab67"
          strokeWidth={radius * 0.006}
        />
      ))}
      {b.lands.map((l) => {
        const seen = s.seen.includes(l.key),
          known = seen || !l.wild || charted(g, l) || l.key === objective;
        if (!known) return null;
        return (
          <g
            key={l.key}
            data-focus={l.key === objective ? l.key : undefined}
            transform={`translate(${l.x} ${l.y})`}
          >
            <ellipse
              rx={Math.max(l.rx, 0.036 * radius)}
              ry={Math.max(l.ry, 0.025 * radius)}
              fill={seen ? "#83ccb0" : "#56647d"}
              stroke={l.key === objective ? "#ffd693" : seen ? "#c7dfbc" : "#777fa2"}
              strokeWidth={radius * 0.009}
            />
            {(radius < 5200 || l.key === objective) && (
              <text
                fontSize={radius * (g.english ? 0.045 : 0.055)}
                fill="#fff4d8"
                stroke="#111832"
                strokeWidth={radius * 0.013}
                paintOrder="stroke"
                y={l.ry + radius * 0.062}
                textAnchor={l.x > radius * 0.67 ? "end" : l.x < -radius * 0.67 ? "start" : "middle"}
              >
                {g.name(l).length > 17 ? g.name(l).slice(0, 16) + "…" : g.name(l)}
              </text>
            )}
          </g>
        );
      })}
      {!s.sailing && <circle cx={s.boat.x} cy={s.boat.y} r={radius * 0.022} fill="#86eaff" />}
      {shift && (
        <circle
          cx={shift.place.x}
          cy={shift.place.y}
          r={radius * 0.042}
          fill="none"
          stroke="#ffce72"
          strokeWidth={radius * 0.017}
        />
      )}
      <circle
        cx={p.x}
        cy={p.y}
        r={radius * 0.035}
        fill="#ff704e"
        stroke="#ffedb6"
        strokeWidth={radius * 0.013}
      />
      <text x={radius * 0.86} y={-radius * 0.66} fontSize={radius * 0.062} fill="#eedfb8">
        ↑ N
      </text>
    </svg>
  );
}
export function FreeWorld({ entries, english }: { entries: PublicEntry[]; english: boolean }) {
  const t = text(english);
  const root = useRef<HTMLElement>(null),
    ops = useRef<Controls | null>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const [hud, setHUD] = useState<HUD>(),
    [sheet, setSheet] = useState<{ p: Panel; game: Lake } | null>(null);
  useEffect(() => {
    const driver = connect(root.current!, entries, english, {
      hud: setHUD,
      modal(p, game) {
        setSheet(p ? { p, game } : null);
      },
    });
    ops.current = driver;
    return () => {
      driver.dispose();
      ops.current = null;
    };
  }, [entries, english]);
  useEffect(() => {
    const d = dialog.current!;
    if (sheet) {
      if (!d.open) d.showModal();
      d.scrollTop = 0;
      d.querySelector("button")?.focus({ preventScroll: true });
    } else if (d.open) d.close();
  }, [sheet]);
  const act = (k: Action) => () => ops.current?.action(k);
  const tools = [
    ["chart", Chart, t("海图", "Chart"), "M"],
    ["pack", Backpack, t("行囊", "Bag"), "B"],
    ["journal", BookOpen, t("旅志", "Journal"), "J"],
    ["save", Cloud, t("存档", "Save"), ""],
    ["settings", Settings2, t("手册", "Guide"), "Esc"],
  ] as const;
  const p = sheet?.p;
  return (
    <section
      ref={root}
      className="o-world"
      data-ready={!!hud}
      data-mode={hud?.sailing ? "sail" : "foot"}
      data-target={hud?.target}
      data-quest={hud?.quest?.id}
      aria-label={t("星落湖自由探索", "Starfall Lake")}
    >
      <canvas
        tabIndex={0}
        aria-label={t(
          "方向键移动，E 互动，Esc 查看帮助",
          "Move with arrows. E interacts. Esc opens the guide.",
        )}
      />
      <div className="o-head">
        <div className="o-place">
          <i className="fire" />
          <div>
            <strong>{hud?.where || t("星落湖", "Starfall Lake")}</strong>
            <small>
              <SunMoon />
              {hud?.when || "…"}
            </small>
          </div>
        </div>
        <nav aria-label={t("探险工具", "Explorer tools")}>
          {tools.map(([a, Icon, label, key]) => (
            <button key={a} aria-label={label} title={label + "  " + key} data-tool={a} onClick={act(a)}>
              <Icon />
              <span>{label}</span>
            </button>
          ))}
          <Link aria-label={t("回到首页", "Back home")} href="/" prefetch={false} title={t("首页", "Home")}>
            <House />
          </Link>
        </nav>
      </div>
      <div className="o-follow">
        {hud?.quest && !hud.goal && (
          <button className="o-quest" onClick={act("quest")} aria-keyshortcuts="L">
            <small>✦　{hud.quest.chapter}</small>
            <strong>{hud.quest.title}</strong>
            <span>{hud.quest.hint}</span>
          </button>
        )}
        {hud?.goal && (
          <button onClick={act("chart")}>
            <Compass />
            {hud.goal}
          </button>
        )}
        <div role="status">{hud?.message}</div>
        {hud?.warning && <div role="alert">{hud.warning}</div>}
      </div>
      <div className="o-stick" role="group" aria-label={t("拖动摇杆", "Move stick")}>
        <span />
      </div>
      <div className="o-bottom">
        <div className="o-gauge" hidden>
          <span />
          <i />
        </div>
        <div className="o-hint">{hud?.hint}</div>
        {hud?.label && (
          <div className="o-actions">
            <button className="o-use" onClick={act("interact")}>
              <kbd>E</kbd>
              <Hand />
              <span>{hud.label}</span>
            </button>
            {hud.count > 1 && (
              <button className="o-cycle" onClick={act("cycle")} aria-label={t("切换目标", "Next target")}>
                <kbd>Q</kbd>
                <ChevronsLeftRight />
              </button>
            )}
          </div>
        )}
        <div className="o-keyboard">
          <span>
            <kbd>WASD</kbd>
            {t("移动", "Move")}
          </span>
          <span>
            <kbd>Shift</kbd>
            {t("加速", "Run")}
          </span>
          <span>
            <kbd>M</kbd>
            {t("海图", "Map")}
          </span>
          <span>
            <kbd>Esc</kbd>
            {t("手册", "Guide")}
          </span>
        </div>
      </div>
      {hud?.finale && (
        <button className="o-finale" onClick={act("interact")}>
          <small>✦　{t("最后一班夜邮", "THE LAST NIGHT POST")}　✦</small>
          <strong>{t("星落湖", "Starfall Lake")}</strong>
          <span>
            {t("第一晚，你为一艘船点亮了灯。", "You lit a lamp for one boat.")}
            <br />
            {t("这一晚，整座湖为你点亮了灯。", "Tonight, the whole lake lights up for you.")}
          </span>
          <small>{t("迎接清晨", "Welcome the morning")}　→</small>
        </button>
      )}
      <dialog
        ref={dialog}
        className="o-dialog"
        data-kind={p?.kind}
        aria-labelledby="o-title"
        onCancel={(e) => {
          e.preventDefault();
          act("close")();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) act("close")();
        }}
      >
        {p && (
          <div>
            <header>
              {p.speaker && <Portrait person={p.speaker} />}
              <div>
                {p.overline && <small>{p.overline}</small>}
                <h2 id="o-title">{p.title}</h2>
              </div>
              <button aria-label={t("关闭", "Close")} onClick={act("close")}>
                <X />
              </button>
            </header>
            <div className="o-body">
              {p.kind === "chart" && <Atlas game={sheet.game} />}
              {p.card && <Postcard {...p.card} />}
              {p.body && <p>{p.body}</p>}
              {!!p.tags?.length && (
                <div className="o-tags">
                  {p.tags.map((tag, i) => (
                    <span key={i}>{tag}</span>
                  ))}
                </div>
              )}
              {p.options?.map((a, i) =>
                a.href ? (
                  <a
                    key={i}
                    className="o-choice"
                    href={a.href}
                    target={a.href.includes("storybook") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                  >
                    <span>{a.label} ↗</span>
                    {a.detail && <small>{a.detail}</small>}
                  </a>
                ) : (
                  <button
                    key={i}
                    disabled={a.disabled}
                    className="o-choice"
                    onClick={() => ops.current?.choose(a)}
                  >
                    <span>
                      {p.kind === "tale" && <kbd>{i + 1}</kbd>}
                      {a.label}
                    </span>
                    {a.detail && <small>{a.detail}</small>}
                  </button>
                ),
              )}
              {p.kind === "settings" && (
                <Link prefetch={false} href="/" className="o-choice">
                  {t("回到博客", "Back to blog")} <ArrowUpRight />
                </Link>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
