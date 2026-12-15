import { fromPublished, type PublicEntry } from "@/lib/world/engine";
import { basin, clamp, point, building, shore } from "@/lib/world/open/geography";
import { Lake, type Near } from "@/lib/world/open/simulation";
import { weather, seasons, text } from "@/lib/world/open/climate";
import { cursor } from "@/lib/world/open/supplies";
import { painting } from "./painting";
import { score } from "./night-score";
import { ledger } from "./mail";
import { postOffice } from "./counter";
import { duty } from "./duty";
import { hudTask } from "@/lib/world/open/campaign";
import { focused } from "@/lib/world/open/legends";
import { talePanel } from "./legends";
import { neighborhoodBook } from "./lake-life";
import { pocket, files } from "./pocket";
import { leg } from "@/lib/world/open/bearing";
import { type Panel, type Option, visit, settings, pack, chart, journal } from "./visits";

export type Action =
  "interact" | "cycle" | "chart" | "journal" | "pack" | "settings" | "save" | "fish" | "close" | "quest";
export type HUD = {
  quest?: ReturnType<typeof hudTask>;
  finale: boolean;
  where: string;
  when: string;
  hint: string;
  label: string;
  count: number;
  index: number;
  goal: string;
  message: string;
  line: boolean;
  sailing: boolean;
  warning: string;
  target: string;
};
type Handler = { hud: (h: HUD) => void; modal: (p: Panel | null, g: Lake) => void };
export type Controls = ReturnType<typeof connect>;
const shortcuts: Record<string, Action> = {
  e: "interact",
  " ": "interact",
  q: "cycle",
  m: "chart",
  b: "pack",
  j: "journal",
  l: "quest",
  f: "fish",
  escape: "settings",
};
export function connect(el: HTMLElement, entries: PublicEntry[], en: boolean, handler: Handler) {
  const t = text(en);
  const canvas = el.querySelector("canvas")!,
    stick = el.querySelector<HTMLElement>(".o-stick")!,
    knob = stick.firstElementChild as HTMLElement;
  const gauge = el.querySelector<HTMLElement>(".o-gauge")!,
    needle = gauge.querySelector("i")!,
    zone = gauge.querySelector("span")!;
  const controller = new AbortController(),
    { signal } = controller;
  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  const music = score();
  function play(id: string) {
    if (game.s.mail.sound && music.enable()) music.cue(id);
  }
  let reduced = mq.matches,
    warning = "";
  const b = basin(fromPublished(entries));
  const store = pocket(b, t, (msg) => (warning = msg));
  let game = new Lake(b, store.s, en, Date.now()),
    paint = painting(canvas, game);
  game.onSound = play;
  let modal: Panel | null = null,
    saveAbort: AbortController | undefined;
  let pressed = new Set<string>(),
    analog = point(),
    pointer = -1;
  let previous = performance.now(),
    frame = 0,
    nextHUD = 0,
    lastSave = 0,
    hidden = 0;
  let targets: Near[] = [],
    selected = 0,
    manual: Near | undefined,
    signature = "",
    hadInput = !!game.s.stats.sailed;
  let catalog = JSON.stringify(entries),
    pending: PublicEntry[] | undefined,
    loading = false,
    lastCheck = Date.now();
  function release() {
    pressed = new Set();
    analog = point();
    pointer = -1;
    knob.style.transform = "";
    stick.classList.remove("o-held");
  }
  function save() {
    store.commit(game.s);
  }
  function renderPanel(p?: Panel | void) {
    manual = undefined;
    modal = p || null;
    release();
    game.stop();
    if (!modal) {
      saveAbort?.abort();
      saveAbort = undefined;
      canvas.focus({ preventScroll: true });
    }
    save();
    handler.modal(modal, game);
    sync();
  }
  function reset(data: PublicEntry[]) {
    save();
    const pendingParcel = game.s.mail.packet;
    catalog = JSON.stringify(data);
    game = new Lake(basin(fromPublished(data)), game.s, en);
    game.onSound = play;
    paint = painting(canvas, game);
    pending = undefined;
    save();
    if (pendingParcel && !game.s.mail.packet) return;
    game.say(
      game.unseen
        ? t("新地标 · ", "New places · ") + game.unseen
        : t("湖上的书目更新了", "Lake catalog updated"),
    );
  }
  async function refresh() {
    if (loading || Date.now() - lastCheck < 60000 || document.hidden) return;
    lastCheck = Date.now();
    loading = true;
    try {
      const res = await fetch("/api/world?lang=" + (en ? "en" : "zh"), { cache: "no-store", signal });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) pending = JSON.stringify(data) === catalog ? undefined : data;
      }
    } catch {
      /* A disconnected reader keeps the last public map until the next check. */
    } finally {
      loading = false;
    }
  }
  function sync() {
    const { s, c, land: l } = game;
    targets = game.targets();
    // Keep the player's explicit Q selection while distances reorder the list.
    const keep = manual;
    selected = keep
      ? targets.findIndex(
          (a) => a.id === keep.id && a.spot?.key === keep.spot?.key &&
            a.find?.id === keep.find?.id && a.label === keep.label,
        )
      : 0;
    if (selected < 0) {
      manual = undefined;
      selected = 0;
    }
    const target = targets[selected];
    const arrival = game.scene.startsWith("call.") && game.cinematic > 2.8 && !game.moving;
    const quest = arrival ? undefined : hudTask(game);
    const label = target?.label || "";
    const nearby = shore(l, game.position) < 125;
    const where = s.room
      ? t(...building[l.zone])
      : s.sailing && !nearby
        ? game.current
          ? t("商船航道", "Trade current")
          : t("星落湖", "Starfall Lake")
        : game.name(l);
    const when =
      t(...(seasons[c.season] as [string, string])) +
      " " +
      c.day +
      "  ·  " +
      c.time +
      "  ·  " +
      t(...(weather[c.sky] as [string, string]));
    const destination = s.mail.shift || s.mail.ride || quest?.id === "legend" || quest?.id === "visitor"
      ? undefined
      : game.b.lookup.get(s.goal);
    const goal = destination ? game.name(destination) + " · " + leg(game, destination).hint : "";
    const hint = game.line
      ? t("指针进金色区域时收线", "Reel in when the needle hits gold")
      : s.mail.ride
        ? t("正在搭乘班船 · 到站后可以下船", "Ferry under way · Land on arrival")
        : goal || (quest && !s.goal)
          ? ""
          : !hadInput && !s.room && !s.sailing && s.port === "home" && !target
            ? t("沿石路向下走，到栈桥登船", "Follow the path south to board")
            : s.room && !target
              ? t("靠近家具互动，向下走出门", "Approach furniture or walk down to exit")
              : !s.sailing && s.port === "home" && !s.stats.sailed && !target
                ? t("向下走到栈桥，或四处逛逛", "Follow the pier south or take a look around")
                : "";
    const message = game.ttl > 0 ? game.notice : "";
    const h = {
      quest,
      finale: game.scene === "home" && game.cinematic > 0,
      where,
      when,
      hint,
      label,
      count: targets.length,
      index: selected + 1,
      goal,
      message,
      line: !!game.line,
      sailing: s.sailing,
      warning,
      target: target?.id || "",
    };
    const next = JSON.stringify(h);
    if (next !== signature) {
      signature = next;
      handler.hud(h);
    }
  }
  function toggle() {
    reduced = !reduced;
    el.toggleAttribute("data-still", reduced);
  }
  function action(kind: Action) {
    if (modal && kind !== "close") return;
    if (game.scene === "home" && game.cinematic && kind !== "close") {
      game.cinematic = 0;
      sync();
      return;
    }
    if (kind === "quest") {
      const tale = focused(game);
      if (tale) return renderPanel(talePanel(game,tale));
      if (hudTask(game)?.id==="visitor")return renderPanel(neighborhoodBook(game));
      renderPanel(
        game.s.mail.shift ? duty(game) : hudTask(game)?.id === "post" ? postOffice(game) : ledger(game),
      );
      return;
    }
    if (kind === "close") {
      renderPanel();
      return;
    }
    if (kind === "settings") {
      const page = settings(t, !reduced, toggle);
      page.options?.push({
        label: game.s.mail.sound ? t("关闭夜邮音乐", "Mute score") : t("开启夜邮音乐", "Enable score"),
        do() {
          game.s.mail.sound = !game.s.mail.sound && music.enable();
          if (game.s.mail.sound) play("launch");
          else music.close();
        },
      });
      renderPanel(page);
      return;
    }
    if (kind === "save") {
      saveAbort = new AbortController();
      renderPanel(
        files(
          game.s,
          t,
          renderPanel,
          (next) => {
            if (!store.commit(next)) return false;
            game = new Lake(game.b, next, en, Date.now());
            game.onSound = play;
            if (!next.mail.sound) music.close();
            paint = painting(canvas, game);
            return true;
          },
          saveAbort.signal,
        ),
      );
      return;
    }
    if (kind === "chart") {
      renderPanel(chart(game));
      return;
    }
    if (kind === "pack") {
      renderPanel(pack(game));
      return;
    }
    if (kind === "journal") {
      renderPanel(journal(game));
      return;
    }
    sync();
    if (kind === "cycle") {
      selected = (selected + 1) % Math.max(1, targets.length);
      manual = targets[selected];
      sync();
      return;
    }
    if (kind === "fish") {
      if (game.s.sailing || game.line || targets.some((a) => a.id === "fish")) game.fish();
      else game.say(t("走到栈桥，或开船抛竿", "Fish at the pier or from your boat"));
      sync();
      return;
    }
    const a = targets[selected];
    if (!a) {
      game.say(t("再靠近一点", "Move closer"));
      sync();
      return;
    }
    const p = visit(game, a);
    manual = undefined;
    selected = 0;
    if (p) renderPanel(p);
    else {
      save();
      sync();
      canvas.focus({ preventScroll: true });
    }
  }
  function choose(option: Option) {
    if (!modal || !modal.options?.includes(option) || !option.do || option.disabled) return;
    renderPanel(option.do());
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (modal) {
      if (modal.kind === "chart" && e.key.toLowerCase() === "m" && !e.repeat) {
        e.preventDefault();
        action("close");
        return;
      }
      if (modal.kind === "tale" && !e.repeat && /^[1-9]$/.test(e.key)) {
        const opt = modal.options?.[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          choose(opt);
        }
      }
      return;
    }
    const k = e.key.toLowerCase();
    if ((k === " " || k === "enter") && e.target instanceof HTMLButtonElement) return;
    if (["w", "a", "s", "d", "shift", "arrowup", "arrowleft", "arrowright", "arrowdown"].includes(k)) {
      e.preventDefault();
      pressed.add(k);
      hadInput = true;
    } else if (Object.hasOwn(shortcuts, k)) {
      e.preventDefault();
      if (!e.repeat) action(shortcuts[k]);
    }
  }
  function axis(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const r = stick.getBoundingClientRect(),
      x = e.clientX - r.x - r.width / 2,
      y = e.clientY - r.y - r.height / 2;
    const max = r.width * 0.36;
    const len = Math.max(max, Math.hypot(x, y));
    analog = point(x / len, y / len);
    if (Math.hypot(x, y) < 6) analog = point();
    knob.style.transform = "translate(" + analog.x * max + "px," + analog.y * max + "px)";
    hadInput = true;
  }
  stick.addEventListener(
    "pointerdown",
    (e) => {
      if (modal || pointer !== -1) return;
      pointer = e.pointerId;
      stick.setPointerCapture(pointer);
      stick.classList.add("o-held");
      axis(e);
    },
    { signal },
  );
  stick.addEventListener("pointermove", axis, { signal });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    stick.addEventListener(event, release, { signal });
  window.addEventListener("keydown", key, { signal });
  window.addEventListener("keyup", (e) => pressed.delete(e.key.toLowerCase()), { signal });
  window.addEventListener(
    "blur",
    () => {
      release();
      game.stop();
      save();
    },
    { signal },
  );
  window.addEventListener("pagehide", save, { signal });
  const has = (a: string, d: string) => Number(pressed.has(a) || pressed.has(d));
  function loop(now: number) {
    if (signal.aborted || document.hidden) return;
    frame = requestAnimationFrame(loop);
    const dt = clamp((now - previous) / 1000, 0, 0.1);
    previous = now;
    if (modal) return;
    if (pending && !game.moving && !game.line) reset(pending);
    const dir = point(
      analog.x + has("d", "arrowright") - has("a", "arrowleft"),
      analog.y + has("s", "arrowdown") - has("w", "arrowup"),
    );
    game.tick(dt, dir, pressed.has("shift") || Math.hypot(analog.x, analog.y) > 0.92);
    const f = game.line;
    if (gauge.hidden === !!f) gauge.hidden = !f;
    if (f) {
      needle.style.left = cursor(f) * 100 + "%";
      zone.style.width = f.width * 100 + "%";
      zone.style.left = (f.center - f.width / 2) * 100 + "%";
    }
    if (now >= nextHUD) {
      sync();
      nextHUD = now + 90;
      if (now - lastSave > 5000) {
        save();
        lastSave = now;
        void refresh();
      }
    }
    paint.draw(dt, reduced, targets[selected]);
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      release();
      game.stop();
      if (document.hidden) {
        music.pause();
        cancelAnimationFrame(frame);
        save();
        hidden = Date.now();
      } else {
        if (game.s.mail.sound) music.enable();
        if (hidden && !modal) game.elapse((Date.now() - hidden) / 1000);
        hidden = 0;
        previous = performance.now();
        void refresh();
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(loop);
      }
    },
    { signal },
  );
  const observer = new ResizeObserver(() => {
    paint.resize();
    paint.draw(0, reduced, targets[selected]);
  });
  observer.observe(canvas);
  sync();
  save();
  frame = requestAnimationFrame(loop);
  return {
    action,
    choose,
    dispose() {
      music.close();
      controller.abort();
      saveAbort?.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      save();
    },
  };
}
