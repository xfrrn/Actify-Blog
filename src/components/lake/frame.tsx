"use client";
/* eslint-disable @next/next/no-img-element */
import {
  siteHref,
  type HomeText,
  type HomeKey,
  type SiteLink,
} from "@/lib/home-options";
import type { HomeConfig, SiteSettings } from "@/lib/site-config";
import Link from "next/link";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  Map as MapIcon,
  Menu,
  Moon,
  Music2,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Ship,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  LanguageToggle,
  useLanguage,
} from "@/components/layout/language-provider";
import { World } from "./world";
import { useLakeAudio } from "./use-lake-audio";
import type { LakeCue } from "./sound";
import { Discover } from "./discover";
import { ReaderProvider } from "./reader-session";
import { ReaderAccount, ReaderEntry } from "./reader-account";
import { afterDialogClose, NavSignal, swapLayout, useRouteMotion } from "@/components/layout/motion";

const initial = {
  time: 2,
  season: 2,
  weather: 0,
  paused: false,
  volume: 0.28,
  melody: false,
};
type Settings = typeof initial;
type Panel = "map" | "settings" | "search" | "saved" | "resources" | "reader";
// Blog URLs are shared. The rendered edition knows whether this is a note.
const NoteContext = createContext<(active: boolean) => void>(() => {});
export function NoteNavigation() {
  const setActive = useContext(NoteContext);
  useLayoutEffect(() => {
    setActive(true);
    return () => setActive(false);
  }, [setActive]);
  return null;
}

type LakeState = {
  settings: Settings;
  clock: string;
  open: (name: Panel) => void;
  cue: (event: LakeCue, pan?: number) => void;
  view: (visible: boolean) => void;
};
const LakeContext = createContext<LakeState>({
  settings: initial,
  clock: "",
  open: () => {},
  cue: () => {},
  view: () => {},
});
const key = "actify:lake:v1";
function useLabels() {
  const { locale, t } = useLanguage();
  const cn = locale === "zh";
  return {
    cn,
    t,
    times: cn
      ? ["清晨", "白天", "黄昏", "夜晚", "跟随时钟"]
      : ["Dawn", "Day", "Dusk", "Night", "Local time"],
    seasons: cn
      ? ["春樱", "盛夏", "秋枫", "冬雪", "跟随月份"]
      : ["Spring", "Summer", "Autumn", "Winter", "Local month"],
    weathers: cn
      ? ["晴", "雨", "雪", "雷雨"]
      : ["Clear", "Rain", "Snow", "Storm"],
    titles: {
      map: cn ? "探索地图" : "Explore",
      settings: cn ? "湖畔场景" : "Lake settings",
      search: cn ? "站内搜索" : "Search",
      saved: cn ? "随身书架" : "Bookmarks",
      reader: cn ? "读者账号" : "Reader account",
      resources: cn ? "资源补给" : "Resources",
    },
  };
}
function readPrefs(scene: SiteSettings["scene"]) {
  const result = {
    ...initial,
    ...scene,
    paused: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  try {
    const v = JSON.parse(localStorage.getItem(key) || "{}");
    for (const k of ["time", "season", "weather"] as const)
      if (
        Number.isInteger(v[k]) &&
        v[k] >= 0 &&
        v[k] <= (k === "weather" ? 3 : 4)
      )
        result[k] = v[k];
    if (Number.isFinite(v.volume) && v.volume >= 0 && v.volume <= 1)
      result.volume = v.volume;
    if (typeof v.melody === "boolean") result.melody = v.melody;
    if (v.paused === true) result.paused = true;
  } catch {}
  return result;
}
export function Pixel({ kind }: { kind: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) World.cover(ref.current, kind);
  }, [kind]);
  return (
    <canvas
      width="144"
      height="82"
      aria-hidden="true"
      ref={ref}
      className="thumb"
    />
  );
}
function Controls({
  settings,
  change,
  sound,
  toggle,
  unavailable,
  showSound,
  interactive,
}: {
  settings: Settings;
  change: (v: Partial<Settings>) => void;
  sound: boolean;
  toggle: () => void;
  unavailable: boolean;
  showSound: boolean;
  interactive: boolean;
}) {
  const { cn, times, seasons, weathers } = useLabels();
  const { theme, setTheme } = useTheme();
  return (
    <>
      <fieldset className="mb-5">
        <legend className="text-sm mb-2">{cn ? "网站外观" : "Appearance"}</legend>
        <div className="lake-select appearance">
          {(["light", "dark", "system"] as const).map((option, i) => (
            <button
              key={option}
              className={theme === option ? "chosen" : ""}
              aria-pressed={theme === option}
              onClick={() => swapLayout("theme", () => setTheme(option), settings.paused)}
            >
              {(cn ? ["浅色", "深色", "跟随系统"] : ["Light", "Dark", "System"])[i]}
            </button>
          ))}
        </div>
      </fieldset>
      {interactive && (
        <>
          <p className="text-sm text-muted-foreground">
            {cn
              ? "光线、季节和天气用于首页。自动模式使用设备时间。"
              : "Scene controls apply to the home page. Auto uses your local clock."}
          </p>
          {(
            [
              ["time", cn ? "光线" : "Light", times],
              ["season", cn ? "季节" : "Season", seasons],
              ["weather", cn ? "天气" : "Weather", weathers],
            ] as const
          ).map(([k, title, items]) => (
            <fieldset key={k} className="mt-4">
              <legend className="text-sm mb-2">{title}</legend>
              <div className="lake-select">
                {items.map((name, i) => (
                  <button
                    key={name}
                    className={settings[k] === i ? "chosen" : ""}
                    aria-pressed={settings[k] === i}
                    onClick={() => change({ [k]: i })}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </>
      )}
      {showSound && (
        <div className="lake-mix">
          <div className="mix-row">
            <button onClick={toggle} aria-pressed={sound}>
              {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
              {cn ? "环境声" : "Ambience"}
            </button>
            <input
              aria-label={cn ? "音量" : "Volume"}
              type="range"
              max="100"
              min="0"
              step="1"
              value={Math.round(settings.volume * 100)}
              onChange={(e) => change({ volume: Number(e.target.value) / 100 })}
            />
            <output>{Math.round(settings.volume * 100)}%</output>
          </div>
          <div className="mix-row">
            <button
              aria-pressed={sound && settings.melody}
              onClick={() => {
                change({ melody: !sound || !settings.melody });
                if (!sound) toggle();
              }}
            >
              <Music2 size={17} />
              {cn ? "湖畔旋律" : "Lake music"}
            </button>
            <small>
              {unavailable
                ? cn
                  ? "无法播放声音，请重试"
                  : "Audio unavailable. Try again."
                : !sound
                  ? cn
                    ? "声音已关闭"
                    : "Sound off"
                  : !settings.volume
                    ? cn
                      ? "音量为零"
                      : "Volume at zero"
                    : cn
                      ? "声音随天气变化"
                      : "Sound follows the weather"}
            </small>
          </div>
        </div>
      )}
      <div className="audio">
        <button
          className="flex items-center gap-2"
          onClick={() => change({ paused: !settings.paused })}
        >
          {settings.paused ? <Play size={16} /> : <Pause size={16} />}
          {settings.paused
            ? cn
              ? "播放动画"
              : "Play scene"
            : cn
              ? "暂停动画"
              : "Pause scene"}
        </button>
        <LanguageToggle />
      </div>
    </>
  );
}
export function LakeFrame({
  children,
  name,
  scene,
  resources,
  navigation,
  preview = false,
  hasReader = false,
}: {
  preview?: boolean;
  hasReader?: boolean;
  children: ReactNode;
  navigation: Pick<HomeConfig, "menu" | "footer" | "logo"> & {
    hidden: HomeKey[];
    copy: HomeText;
    custom: boolean;
  };
} & Pick<SiteSettings, "name" | "scene" | "resources">) {
  const { resolvedTheme, setTheme } = useTheme();
  const [readingNote, setReadingNote] = useState(false);
  const route = usePathname(),
    path = preview ? "/" : route,
    { cn, t, titles } = useLabels();
  useEffect(() => {
    if (path.startsWith("/projects/")) award("builder");
  }, [path]);
  const [prefs, setPrefs] = useState(initial),
    [now, setNow] = useState<Date | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null),
    dlg = useRef<HTMLDialogElement>(null);
  const [panelSession, beginPanel] = useState(0);
  useLayoutEffect(() => {
    // Mount the controls before the browser resolves modal focus and layout.
    const dialog = dlg.current;
    if (!panel || !dialog || dialog.open) return;
    const search = dialog.querySelector<HTMLInputElement>('input[type="search"]');
    if (search) search.autofocus = true;
    dialog.showModal();
  }, [panel, panelSession]);
  const open = useCallback((name: Panel) => {
    if (dlg.current?.open) {
      if (dlg.current.dataset.lakePanel !== name) {
        swapLayout("panel", () => setPanel(name), !!dlg.current.closest('[data-paused="true"]'));
      } else if (name === "search") {
        dlg.current.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
      }
      return;
    }
    // Escape followed immediately by Ctrl+K can reuse the outgoing search.
    // Mount a fresh input so focus and its query start in the right place.
    beginPanel((id) => id + 1);
    setPanel(name);
  }, []);
  const close = () => dlg.current?.close();
  const [signedIn, announceSignIn] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    const timer = setTimeout(() => announceSignIn(false), 2400);
    return () => clearTimeout(timer);
  }, [signedIn]);
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("search");
      }
    }
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const refreshMotion = () => {
      const { paused } = readPrefs(scene);
      setPrefs((previous) => ({ ...previous, paused }));
    };
    if (!preview) {
      document.addEventListener("keydown", shortcuts);
      motion.addEventListener("change", refreshMotion);
    }
    const init = requestAnimationFrame(() => {
      setPrefs(
        preview ? { ...initial, ...scene, paused: true } : readPrefs(scene),
      );
      setNow(new Date());
    });
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => {
      cancelAnimationFrame(init);
      clearInterval(id);
      motion.removeEventListener("change", refreshMotion);
      document.removeEventListener("keydown", shortcuts);
    };
  }, [open, scene, preview]);
  function change(values: Partial<Settings>) {
    if (values.season === 3) award("snow");
    const next = { ...prefs, ...values };
    setPrefs(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  const hour = now?.getHours() ?? 18;
  const settings = {
    ...prefs,
    time:
      prefs.time === 4
        ? hour < 5
          ? 3
          : hour < 8
            ? 0
            : hour < 17
              ? 1
              : hour < 19
                ? 2
                : 3
        : prefs.time,
    season:
      prefs.season === 4
        ? Math.floor((((now?.getMonth() ?? 9) + 10) % 12) / 3)
        : prefs.season,
  };
  const clock = now?.toTimeString().slice(0, 5) || "";
  const { hidden, copy } = navigation,
    lang = cn ? "zh" : "en";
  const visible = (item: SiteLink) =>
    item.visible && siteHref(item.href, lang, hidden);
  const links = navigation.menu.filter(visible);
  const home = path === "/";
  const content = useRouteMotion<HTMLDivElement>(`${lang}:${path}`, preview || prefs.paused);
  const { sound, error, toggle, cue, view } = useLakeAudio(
    settings,
    !preview && !hidden.includes("sound"),
  );
  const renderLink = (
    { href, icon, newTab, ...label }: SiteLink,
    index: number,
    mode: "bar" | "map" | "footer",
  ) => {
    const target = siteHref(href, lang, hidden);
    const body = (
      <>
        {mode === "map" && <Pixel kind={icon} />}
        <span>{label[lang]}</span>
      </>
    );
    if (
      target === "saved" ||
      target === "resources" ||
      target === "map" ||
      target === "search" ||
      target === "settings"
    ) {
      return (
        <button key={index} onClick={() => open(target)}>
          {body}
        </button>
      );
    }
    return (
      <Link
        key={index}
        href={target}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        className={
          mode === "bar" &&
          (path === target ||
            (href === "/projects" && path.startsWith("/projects/")) ||
            (href === (readingNote ? "/notes" : "/blog") && /^\/(zh\/)?blog\//.test(path)))
            ? "here"
            : undefined
        }
        onClick={mode === "map" ? close : undefined}
      >
        {body}
        {mode === "bar" && <NavSignal />}
      </Link>
    );
  };
  // Match the server markup until hydration. CSS reads the pre-paint attribute directly.
  const dark = !!now && resolvedTheme === "dark";
  const switchLabel = dark
    ? cn ? "切换到浅色" : "Switch to light"
    : cn ? "切换到深色" : "Switch to dark";
  const site = (
    <ReaderProvider
      open={open}
      preview={preview}
      required={hasReader || panel === "reader" || path.endsWith("/reader")}
    >
      <div
        data-paused={prefs.paused}
        className={`lake ${dark ? "dark" : "day"} ${home ? "sky" : ""}`}
        onClickCapture={(event) => {
          // Cancel a running anchor scroll before Next changes pages. Let the
          // router handle the new scroll position and back/forward restoration.
          if (!home || preview || prefs.paused || !location.hash || event.button ||
              event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
          if (link && !link.target && link.origin === location.origin && link.pathname !== path) {
            window.scrollTo({ top: window.scrollY, behavior: "instant" });
          }
        }}
      >
        <header
          className={home && hidden.includes("hero") ? "bar plain" : "bar"}
        >
          <Link className="logo" href="/">
            {navigation.logo ? (
              <img
                className="size-8 shrink-0 rounded-md object-cover"
                src={navigation.logo}
                alt=""
              />
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 18 20"
                shapeRendering="crispEdges"
              >
                <path
                  fill="#ff7543"
                  d="M4 15v-2H2V9h2V6h2v2h1V5h2V0h1v2h2v4h1v3h1V7h1v3h1v4h-2v2H4z"
                />
                <path
                  fill="#ffcb64"
                  d="M6 16v-2H5v-4h2v2h1V8h2V6h1v5h2v4h-2v1z"
                />
                <path fill="#fff4bb" d="M8 16v-3h1v-2h1v2h1v3z" />
                <path
                  stroke="#db8a57"
                  strokeWidth="1.6"
                  d="M1 16l16 3m-16 0 16-3"
                />
              </svg>
            )}
            <span>{name}</span>
          </Link>
          <nav className="lake-nav" aria-label={t.navigation}>
            {links.slice(0, 5).map((item, i) => renderLink(item, i, "bar"))}
            {!!links.length && (
              <button onClick={() => open("map")}>
                <span>{copy.explore}</span>
                <ChevronDown className="ico" />
              </button>
            )}
          </nav>
          <div className="actions">
            <LanguageToggle />
            <button
              className="tool appearance-toggle"
              aria-label={switchLabel}
              title={switchLabel}
              onClick={() => swapLayout("theme", () => setTheme(dark ? "light" : "dark"), prefs.paused)}
            >
              {dark ? <Sun className="ico" /> : <Moon className="ico" />}
            </button>
            <button
              className="tool"
              aria-label={titles.search}
              title="Ctrl + K"
              onClick={() => open("search")}
            >
              <Search className="ico" />
            </button>
            {!hidden.includes("sound") && (
              <button
                className="tool"
                aria-label={cn ? "湖浪声" : "Lake waves"}
                title={
                  cn
                    ? sound
                      ? "关闭环境声"
                      : "打开环境声"
                    : sound
                      ? "Mute ambience"
                      : "Play ambience"
                }
                aria-pressed={sound}
                onClick={toggle}
              >
                {sound ? (
                  <Volume2 className="ico" />
                ) : (
                  <VolumeX className="ico" />
                )}
              </button>
            )}
            <button
              className="tool"
              aria-label={titles.settings}
              onClick={() => open("settings")}
            >
              <SlidersHorizontal className="ico" />
            </button>
            <ReaderEntry mode="nav" />
            {!!links.length && (
              <button
                className="tool mobile"
                aria-label={copy.map}
                onClick={() => open("map")}
              >
                <Menu className="ico" />
              </button>
            )}
          </div>
        </header>
        {signedIn && !panel ? (
          <div className="toast" role="status">
            {cn ? "已登录读者账号" : "Signed in to your reader account"}
          </div>
        ) : error && !panel && (
          <div className="toast" role="status">
            {cn
              ? "此浏览器暂时无法播放声音"
              : "Audio is unavailable in this browser"}
          </div>
        )}
        <div
          id="main-content"
          ref={content}
          className={
            home
              ? ""
              : "lake-inner" +
                (path === "/projects" ||
                path === "/blog" ||
                path === "/zh/blog" ||
                path.includes("/blog/category/")
                  ? " lake-wide"
                  : "")
          }
        >
          {children}
        </div>
        {!hidden.includes("footer") && (
          <footer className="wrap lake-footer">
            {!hidden.includes("footerBrand") && (
              <Link href="/">✦　{copy.footerBrand}</Link>
            )}
            {navigation.footer
              .filter(visible)
              .map((item, i) => renderLink(item, i, "footer"))}
            {copy.footerNote && <p>{copy.footerNote}</p>}
          </footer>
        )}
        {!preview && (
          <dialog
            data-lake-panel={panel}
            aria-labelledby="lake-panel-title"
            ref={dlg}
            onClick={(e) => {
              if (e.target === dlg.current) {
                const r = e.currentTarget.getBoundingClientRect();
                if (
                  e.clientX < r.left ||
                  e.clientX > r.right ||
                  e.clientY < r.top ||
                  e.clientY > r.bottom
                )
                  close();
              }
            }}
            onClose={(event) => {
              // A queued close event can arrive after Ctrl+K has reopened the dialog.
              afterDialogClose(event.currentTarget, () => setPanel(null));
            }}
          >
            <div className="lake-row">
              <p id="lake-panel-title">
                {!panel || panel === "map" ? copy.map : titles[panel]}
              </p>
              <button
                className="tool"
                aria-label={cn ? "关闭" : "Close"}
                onClick={close}
              >
                <X className="ico" />
              </button>
            </div>
            {panel === "reader" && (
              <ReaderAccount
                close={close}
                art={<Pixel kind={2} />}
                onVerified={() => {
                  if (dlg.current?.dataset.lakePanel === "reader") close();
                  announceSignIn(true);
                }}
              />
            )}
            {panel === "map" && <ReaderEntry mode="map" close={close} />}
            {panel === "map" && !hidden.includes("passport") && (
              <Passport cn={cn} voyage={!hidden.includes("voyage")} />
            )}
            {panel === "map" && (
              <div className="lake-map">
                {links.map((item, i) => renderLink(item, i, "map"))}
              </div>
            )}
            {panel === "settings" && (
              <Controls
                settings={prefs}
                showSound={!hidden.includes("sound")}
                interactive={!hidden.includes("hero") && !navigation.custom}
                change={change}
                sound={sound}
                toggle={toggle}
                unavailable={error}
              />
            )}
            {panel === "resources" &&
              resources.map(({ name: n, url, tags, description }) => (
                <a
                  key={url}
                  className="hit"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    {n} ↗ <small>{tags}</small>
                    {description && (
                      <small className="block">{description}</small>
                    )}
                  </span>
                </a>
              ))}
            {(panel === "search" || panel === "saved") && (
              <Discover key={panel + panelSession} saved={panel === "saved"} close={close} />
            )}
          </dialog>
        )}
      </div>
    </ReaderProvider>
  );
  return (
    <LakeContext.Provider value={{ settings, clock, open, cue, view }}>
      <NoteContext.Provider value={setReadingNote}>{site}</NoteContext.Provider>
    </LakeContext.Provider>
  );
}
export function LakeHero({
  name,
  tagline,
  copy,
  hidden,
  visual,
}: {
  name: string;
  tagline: string;
  copy: HomeText;
  hidden: HomeKey[];
  visual: Pick<HomeConfig, "heroImage" | "tone" | "spots">;
}) {
  const { settings, clock, open, cue, view } = useContext(LakeContext),
    { time, season, weather, paused } = settings;
  const { cn, t, times, weathers } = useLabels();
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<ReturnType<typeof World.mount> | null>(null);
  const [caught, setCaught] = useState(false);
  const [failedImage, failImage] = useState("");
  const image = visual.heroImage === failedImage ? "" : visual.heroImage;
  const { resolvedTheme } = useTheme();
  const light = resolvedTheme !== "dark";
  const mountSettings = useRef({ time, season, weather, paused, light });
  useLayoutEffect(() => {
    mountSettings.current = { time, season, weather, paused, light };
    scene.current?.update(mountSettings.current);
  }, [time, season, weather, paused, light]);
  useEffect(() => {
    if (image || !canvas.current) return;
    const instance = World.mount(canvas.current, mountSettings.current, {
      cue,
      view,
      onCatch: setCaught,
    });
    scene.current = instance;
    return () => {
      instance.destroy();
      scene.current = null;
    };
  }, [image, cue, view]);
  return (
    <section
      className="world"
      id="hero"
      data-tone={visual.tone}
      data-night={time === 3}
      data-custom={!!image}
    >
      {image ? (
        <img id="lake" src={image} alt="" onError={() => failImage(image)} />
      ) : (
        <canvas id="lake" ref={canvas} aria-hidden="true" />
      )}
      <div className="hero-copy">
        {!hidden.includes("badge") && (
          <div className="lake-tag">✦　{copy.badge}　✦</div>
        )}
        <h1 className={name.length > 10 ? "long-name" : undefined}>{name}</h1>
        <p>{tagline}</p>
      </div>
      <div className={image ? "scene-links" : "contents"}>
        {(
          [
            ["home", "hotHome", copy.homeSpot],
            ["work", "hotWork", copy.workSpot],
            ["post", "hotPost", copy.postSpot],
          ] as const
        ).map(([id, key, label]) => {
          const href = siteHref(visual.spots[key], cn ? "zh" : "en", hidden);
          if (hidden.includes(key) || !href) return null;
          return (
            <Link
              key={id}
              href={href}
              id={"spot-" + id}
              aria-label={label}
              className={image ? "lake-button" : "spot"}
            >
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
      {!image && !hidden.includes("fishing") && (
        <button
          id="spot-fish"
          className="spot"
          onClick={() => {
            award("fish");
            scene.current?.catch();
          }}
        >
          <span>{copy.fish}</span>
        </button>
      )}
      <div className="ctrl">
        <button onClick={() => open("map")}>
          <MapIcon className="ico" />
          {copy.map}
        </button>
        {!hidden.includes("voyage") && (
          <Link
            href={cn ? "/zh/world" : "/world"}
            prefetch={false}
            className="lake-button voyage-link"
            onClick={() => cue("voyage")}
          >
            <Ship className="ico" aria-hidden />
            {cn ? "星落湖" : "Starfall Lake"}
          </Link>
        )}
        <button onClick={() => open("settings")}>
          {time === 3 ? <Moon className="ico" /> : <Sun className="ico" />}
          {image ? (
            cn ? (
              "设置"
            ) : (
              "Settings"
            )
          ) : (
            <>
              {times[time]} · {weathers[weather]}
            </>
          )}
          {!hidden.includes("clock") && <span className="time">{clock}</span>}
        </button>
      </div>
      <div role="status" className="toast">
        {caught ? copy.caught : ""}
      </div>
      <noscript>
        <Link className="absolute bottom-20 left-8" href="/blog">
          {t.blog}
        </Link>
      </noscript>
    </section>
  );
}
function award(key: string) {
  try {
    localStorage.setItem("lake-badge:" + key, "1");
  } catch {}
}
const passportBadges = [
    ["fish", "湖畔渔夫", "Angler"],
    ["snow", "冬日旅人", "Snowfall"],
    ["reader", "图书馆常客", "Reader"],
    ["builder", "工坊访客", "Maker"],
    ["ferryman", "星落湖摆渡人", "Starfall ferryman"],
];
function Passport({ cn, voyage }: { cn: boolean; voyage: boolean }) {
  const [awards, set] = useState<string[]>([]);
  const badges = passportBadges.filter(([key]) => voyage || key !== "ferryman");
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        set(
          passportBadges.map(([key]) => key).filter((k) =>
            localStorage.getItem("lake-badge:" + k),
          ),
        );
      } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <details className="my-3 text-sm">
      <summary>
        {cn ? "湖畔护照 · 本机" : "Local passport"} {badges.filter(([key]) => awards.includes(key)).length}/{badges.length}
      </summary>
      {badges.map(([k, zh, en]) => (
        <p key={k} className="my-2">
          {awards.includes(k) ? "✦" : "◇"} {cn ? zh : en}
        </p>
      ))}
    </details>
  );
}
