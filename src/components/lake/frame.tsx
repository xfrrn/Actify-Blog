"use client";
import type { SiteSettings } from "@/lib/site-config";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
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
  Search,
  SlidersHorizontal,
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
import { createLakeSound } from "./sound";
import { Discover } from "./discover";

const initial = { time: 2, season: 2, weather: 0, paused: false, light: false };
type Settings = typeof initial;
type Panel = "map" | "settings" | "search" | "saved" | "resources";
type LakeState = {
  settings: Settings;
  clock: string;
  open: (name: Panel) => void;
};
const LakeContext = createContext<LakeState>({
  settings: initial,
  clock: "",
  open: () => {},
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
    for (const k of ["paused", "light"] as const)
      if (typeof v[k] === "boolean") result[k] = v[k];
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
  volume,
  setVolume,
}: {
  settings: Settings;
  change: (v: Partial<Settings>) => void;
  sound: boolean;
  toggle: () => void;
  volume: number;
  setVolume: (v: number) => void;
}) {
  const { cn, t, times, seasons, weathers } = useLabels();
  return (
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
      <div className="audio">
        <button onClick={toggle} aria-pressed={sound}>
          {sound
            ? cn
              ? "关闭湖浪声"
              : "Mute waves"
            : cn
              ? "打开湖浪声"
              : "Play waves"}
        </button>
        <input
          aria-label={cn ? "音量" : "Volume"}
          type="range"
          max=".8"
          min="0"
          step=".02"
          value={volume}
          onChange={(e) => setVolume(+e.target.value)}
        />
        <button onClick={() => change({ paused: !settings.paused })}>
          {settings.paused
            ? cn
              ? "播放动画"
              : "Play scene"
            : cn
              ? "暂停动画"
              : "Pause scene"}
        </button>
      </div>
      <div className="audio">
        <button
          className="flex items-center gap-2"
          onClick={() => change({ light: !settings.light })}
          aria-label={t.toggleTheme}
        >
          {settings.light ? <Moon size={17} /> : <Sun size={17} />}
          {settings.light
            ? cn
              ? "深色阅读"
              : "Dark reading"
            : cn
              ? "浅色阅读"
              : "Light reading"}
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
}: { children: ReactNode } & Pick<
  SiteSettings,
  "name" | "scene" | "resources"
>) {
  const path = usePathname(),
    { cn, t, titles } = useLabels();
  useEffect(() => {
    if (path.startsWith("/projects/")) award("builder");
  }, [path]);
  const [prefs, setPrefs] = useState(initial),
    [now, setNow] = useState<Date | null>(null);
  const [panel, setPanel] = useState<Panel>("map"),
    dlg = useRef<HTMLDialogElement>(null);
  const audio = useRef<ReturnType<typeof createLakeSound> | null>(null);
  const [sound, setSound] = useState(false),
    [volume, setVolume] = useState(0.28);
  const open = useCallback((name: Panel) => {
    setPanel(name);
    dlg.current?.showModal();
  }, []);
  const close = () => dlg.current?.close();
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("search");
      }
    }
    document.addEventListener("keydown", shortcuts);
    const init = requestAnimationFrame(() => {
      setPrefs(readPrefs(scene));
      setNow(new Date());
    });
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => {
      cancelAnimationFrame(init);
      clearInterval(id);
      document.removeEventListener("keydown", shortcuts);
      void audio.current?.close();
      audio.current = null;
    };
  }, [open, scene]);
  function change(values: Partial<Settings>) {
    if (values.season === 3) award("snow");
    const next = { ...prefs, ...values };
    setPrefs(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  function toggle() {
    if (audio.current) {
      void audio.current.close();
      audio.current = null;
      setSound(false);
      return;
    }
    const a = createLakeSound();
    audio.current = a;
    void a.start();
    a.set(volume);
    setSound(true);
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
  const links: [[string, string, number], ...[string, string, number][]] = [
    ["/", t.home, 0],
    [cn ? "/zh/blog" : "/blog", cn ? "文章" : t.blog, 7],
    ["/projects", t.projects, 1],
    ["/notes", cn ? "短记" : "Notes", 2],
    ["/lab", cn ? "SEO 实验" : "SEO lab", 6],
    ["resources", titles.resources, 5],
    ["/#feedback", cn ? "留言" : "Feedback", 3],
    ["/#about", t.about, 4],
    ["saved", titles.saved, 7],
  ];
  const home = path === "/";
  return (
    <LakeContext.Provider value={{ settings, clock, open }}>
      <div
        data-paused={prefs.paused}
        className={`lake ${prefs.light ? "day" : "dark"} ${home ? "sky" : ""}`}
      >
        <header className="bar">
          <Link className="logo" href="/">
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
            {name}
          </Link>
          <nav className="lake-nav" aria-label={t.navigation}>
            {links.slice(0, 4).map(([url, name]) => (
              <Link key={url} href={url} className={path === url ? "here" : ""}>
                {name}
              </Link>
            ))}
            <button onClick={() => open("map")}>
              {cn ? "探索" : "Explore"}
              <ChevronDown className="ico" />
            </button>
          </nav>
          <div className="actions">
            <LanguageToggle />
            <button
              className="tool"
              aria-label={titles.search}
              title="Ctrl + K"
              onClick={() => open("search")}
            >
              <Search className="ico" />
            </button>
            <button
              className="tool"
              aria-label={cn ? "湖浪声" : "Lake waves"}
              aria-pressed={sound}
              onClick={toggle}
            >
              {sound ? (
                <Volume2 className="ico" />
              ) : (
                <VolumeX className="ico" />
              )}
            </button>
            <button
              className="tool"
              aria-label={titles.settings}
              onClick={() => open("settings")}
            >
              <SlidersHorizontal className="ico" />
            </button>
            <button
              className="tool mobile"
              aria-label={titles.map}
              onClick={() => open("map")}
            >
              <Menu className="ico" />
            </button>
          </div>
        </header>
        <div
          id="main-content"
          className={
            home
              ? ""
              : "lake-inner" +
                (path === "/projects" || path === "/blog" || path === "/zh/blog"
                  ? " lake-wide"
                  : "")
          }
        >
          {children}
        </div>
        <footer className="wrap lake-footer">
          <Link href="/">✦　{name}</Link>
          <Link href="/reader">{cn ? "订阅" : "Subscribe"}</Link>
          <a href="/rss.xml">RSS</a>
          <button onClick={() => open("map")}>{titles.map} ↑</button>
        </footer>
        <dialog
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
            if (!event.currentTarget.open) setPanel("map");
          }}
        >
          <div className="lake-row">
            <p id="lake-panel-title">{titles[panel]}</p>
            <button
              className="tool"
              aria-label={cn ? "关闭" : "Close"}
              onClick={close}
            >
              <X className="ico" />
            </button>
          </div>
          {panel === "map" && <Passport cn={cn} />}
          {panel === "map" && (
            <div className="lake-map">
              {links.map(([url, name, kind]) =>
                url === "resources" || url === "saved" ? (
                  <button
                    key={url}
                    className="text-[13px]"
                    onClick={() => open(url)}
                  >
                    <Pixel kind={kind} />
                    {name}
                  </button>
                ) : (
                  <Link key={url} href={url} onClick={close}>
                    <Pixel kind={kind} />
                    {name}
                  </Link>
                ),
              )}
            </div>
          )}
          {panel === "settings" && (
            <Controls
              settings={prefs}
              change={change}
              sound={sound}
              toggle={toggle}
              volume={volume}
              setVolume={(v) => {
                setVolume(v);
                audio.current?.set(v);
              }}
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
            <Discover key={panel} saved={panel === "saved"} close={close} />
          )}
        </dialog>
      </div>
    </LakeContext.Provider>
  );
}
export function LakeHero({ name, tagline }: { name: string; tagline: string }) {
  const { settings, clock, open } = useContext(LakeContext),
    { time, season, weather, paused } = settings;
  const { cn, t, titles, times, weathers } = useLabels();
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<ReturnType<typeof World.mount> | null>(null);
  const [caught, setCaught] = useState(false);
  useEffect(() => {
    const instance = World.mount(canvas.current!, { ...initial });
    scene.current = instance;
    return () => {
      instance.destroy();
      scene.current = null;
    };
  }, []);
  useEffect(() => {
    scene.current?.update({ time, season, weather, paused });
  }, [time, season, weather, paused]);
  useEffect(() => {
    if (!caught) return;
    const id = setTimeout(() => setCaught(false), 3700);
    return () => clearTimeout(id);
  }, [caught]);
  return (
    <section className="world" id="hero">
      <canvas id="lake" ref={canvas} aria-hidden="true" />
      <div className="hero-copy">
        <div className="lake-tag">✦　FIELD NOTES　✦</div>
        <h1>{name}</h1>
        <p>{tagline}</p>
      </div>
      {[
        [
          "home",
          cn ? "图书馆 · 读文章" : "Library · Blog",
          cn ? "/zh/blog" : "/blog",
        ],
        ["work", cn ? "电脑 · 看作品" : "Studio · Projects", "/projects"],
        ["post", cn ? "邮箱 · 写留言" : "Mailbox · Feedback", "/#feedback"],
      ].map(([id, name, url]) => (
        <Link
          key={id}
          href={url}
          id={"spot-" + id}
          aria-label={name}
          className="spot"
        >
          <span>{name}</span>
        </Link>
      ))}
      <button
        id="spot-fish"
        className="spot"
        onClick={() => {
          award("fish");
          scene.current?.catch();
          setCaught(true);
        }}
      >
        <span>{cn ? "试试钓鱼" : "Try fishing"}</span>
      </button>
      <div className="ctrl">
        <button onClick={() => open("map")}>
          <MapIcon className="ico" />
          {titles.map}
        </button>
        <button onClick={() => open("settings")}>
          {time === 3 ? <Moon className="ico" /> : <Sun className="ico" />}
          {times[time]} · {weathers[weather]}
          <span className="time">{clock}</span>
        </button>
      </div>
      <div role="status" className="toast">
        {caught
          ? cn
            ? "钓到一条金鱼！旁边的猫醒了。"
            : "A goldfish! The cat is awake."
          : ""}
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
function Passport({ cn }: { cn: boolean }) {
  const [awards, set] = useState<string[]>([]);
  const badges = [
    ["fish", "湖畔渔夫", "Angler"],
    ["snow", "冬日旅人", "Snowfall"],
    ["reader", "图书馆常客", "Reader"],
    ["builder", "工坊访客", "Maker"],
  ];
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        set(
          ["fish", "snow", "reader", "builder"].filter((k) =>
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
        {cn ? "湖畔护照 · 本机" : "Local passport"} {awards.length}/4
      </summary>
      {badges.map(([k, zh, en]) => (
        <p key={k} className="my-2">
          {awards.includes(k) ? "✦" : "◇"} {cn ? zh : en}
        </p>
      ))}
    </details>
  );
}
