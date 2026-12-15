import {
  type Basin,
  type Land,
  type Point,
  type Spot,
  add,
  point,
  roomFloor,
  roomSpots,
  dock,
  bottleSpot,
  onPier,
  launch,
  canWalk,
  onLand,
  iceBridge,
  afloat,
  landing,
  currentLane,
  distance,
  nearest,
  door,
  shore,
  ferry,
  building,
} from "./geography.ts";
import { approach, discoveries, tide, type Find } from "./tides.ts";
import { type Save, count, remember, log } from "./save.ts";
import { type Fishing, cast, reel, goods } from "./supplies.ts";
import { boxAt, current, editionAtPress, readyToPost } from "./postoffice.ts";
import { type Sky, climate, text, placeName, resident, animal, harvest, restTime } from "./climate.ts";
import { updateEvents, who } from "./errands.ts";
import { type Voyage, voyage, advance } from "../voyages.ts";
import { translate } from "../language.ts";
import { hasPass, nearby } from "./campaign.ts";
import { atSea, cruise, servicesFor } from "./shipping.ts";
import { fairPoint, today } from "./calendar.ts";
import { line } from "./script.ts";
import { deal, eventPoint } from "./director.ts";
import { tales, focused, waypoint, lines, actions } from "./legends.ts";
import { shiftPoint } from "./pilot.ts";
import { onShore } from "./sunday.ts";
import { neighborhood, hallSite, hallName } from "./growth.ts";
import { destination, reconcile, atHall } from "./neighbors.ts";

export type Near = { id: string; label: string; pos: Point; spot?: Spot; find?: Find };
const interactionLabels = {
  pier: ["登船", "Board"],
  fish: ["钓鱼", "Fish"],
  board: ["告示牌", "Notice board"],
  nest: ["水边的渔线", "Fishing line"],
  star: ["星纹石碑", "Star stone"],
  well: ["泉眼", "Spring"],
  pot: ["花圃", "Garden"],
  bed: ["休息", "Rest"],
  exit: ["出门", "Go out"],
  shelf: ["书架", "Bookshelf"],
  bench: ["工作台", "Craft"],
  stove: ["炉灶", "Cook"],
  relic: ["古印", "Seal"],
} as const;
export const chartSize = 128;
export const unlocked = hasPass;
function fogCell(p: Point) {
  return Math.round(p.x / chartSize) + "/" + Math.round(p.y / chartSize);
}
export function fixLocation(b: Basin, s: Save, c: Sky) {
  const port = b.lookup.get(s.port) || b.lands[0];
  const snow = b.lookup.get("snow")!;
  const was = s.at;
  // When ice melts, the last firm bank is the observatory, not a path
  // across open water. If a published island disappears, recover at home.
  if (
    !s.sailing &&
    (s.port === "snow" || (!onLand(b, s.at) && iceBridge(b, s.at))) &&
    !s.room &&
    !c.winter
  ) {
    s.port = "ai";
    s.at = point(snow.x, snow.y + 470 + 46);
  }
  if (s.sailing) {
    if (!afloat(b, s.at, c.winter)) {
      let found = false;
      for (let n = 8; !found && n <= 360; n += 8)
        for (let j = 0; j < 24; j++) {
          const p = add(was, point(n * Math.cos((j * Math.PI) / 12), n * Math.sin((j * Math.PI) / 12)));
          if (afloat(b, p, c.winter)) {
            s.at = p;
            found = true;
            break;
          }
        }
      if (!found) s.at = launch(port);
    }
    s.boat = s.at;
  } else {
    if (!b.lookup.has(s.port) || (s.room && (port.wild || !roomFloor(s.at)))) {
      s.room = false;
      s.at = door(port);
      s.port = port.key;
    }
    const here = onLand(b, s.at);
    if (
      !s.room &&
      (!here || !canWalk(here, s.at)) &&
      !(c.winter && iceBridge(b, s.at) && (!here || shore(here, s.at) > -3))
    )
      s.at = dock(b.lookup.get(s.port) || port);
    const mooring = b.lookup.get(s.port === "snow" ? "ai" : s.port) || port;
    if (!afloat(b, s.boat, c.winter) || distance(s.boat, mooring) > 340) s.boat = launch(mooring);
  }
  return was !== s.at;
}
export class Lake {
  growth: ReturnType<typeof neighborhood>;
  legends: ReturnType<typeof tales>;
  b: Basin;
  s: Save;
  c: Sky;
  english: boolean;
  t: ReturnType<typeof text>;
  story: Voyage;
  velocity = point();
  moving = false;
  steps = 0;
  line?: Fishing;
  nearest: Land;
  explored: Set<string>;
  unseen: number;
  finds: Find[] = [];
  tideKey = "";
  lastCell = "";
  notice = "";
  ttl = 0;
  flash = 0;
  current = false;
  scene = "";
  cinematic = 0;
  onSound?: (id: string) => void;
  cue(id: string) {
    if (!id.startsWith("tone.")) {
      this.scene = id;
      this.cinematic = id === "home" ? 9 : id.startsWith("call.") ? 6 : 3;
    }
    this.onSound?.(id);
  }
  constructor(b: Basin, s: Save, english = false, now = s.stamp) {
    this.b = b;
    this.growth = neighborhood(b.world);
    this.legends = tales(b);
    if (s.mail.errand && !this.legends.has(s.mail.errand)) {
      delete s.mail.errand;
      s.goal = "";
    }
    this.s = s;
    reconcile(this);
    this.english = english;
    this.t = text(english);
    this.story = voyage(b.world, s.story, english);
    s.story = this.story.progress;
    const published = b.world.items.map(editionAtPress);
    const withdrawn = s.mail.packet && !current(this);
    if (withdrawn) s.mail.packet = null;
    const old = new Set(s.previous);
    this.unseen = s.flags.visitor ? published.filter((x) => !old.has(x)).length : 0;
    s.flags.visitor = 1;
    s.previous = published;
    if (!b.lookup.has(s.goal)) s.goal = "";
    this.explored = new Set(s.chart);
    this.c = climate(s);
    this.nearest = b.lands[0];
    this.elapse(Math.max(0, (now - s.stamp) / 1000));
    s.stamp = now;
    if (this.unseen) this.say(this.t("新地标 · ", "New finds · ") + this.unseen);
    if (withdrawn)
      this.say(this.t("版本已更换或撤回，邮包已退回。", "Edition replaced or withdrawn. Parcel returned."));
  }
  get land() {
    return this.s.sailing ? this.nearest : this.b.lookup.get(this.s.port) || this.b.lands[0];
  }
  get position() {
    return this.s.room ? door(this.land) : this.s.at;
  }
  get moment() {
    const m = this.story.current.moment;
    if (!m) return;
    return this.english ? translate(m, this.story.opening, this.b.world) : m;
  }
  name(l: Land) {
    return placeName(l, this.english);
  }
  say(message: string) {
    this.notice = message;
    this.ttl = 3.8;
  }
  elapse(delta: number) {
    const s = this.s,
      old = s.history[0];
    if (!atSea(s) && !s.mail.ride) s.age += Math.max(0, delta);
    this.c = climate(s);
    for (const [id, until] of Object.entries(s.taken)) {
      if (id.startsWith("tide.") ? until <= this.c.slot : until < this.c.day) delete s.taken[id];
    }
    if (fixLocation(this.b, s, this.c))
      this.say(this.t("水位变化，已在安全处停稳", "Water changed. You’re on safe ground."));
    this.nearest = nearest(this.b, this.position);
    updateEvents(s, this.c);
    if (s.history[0] !== old)
      this.say(this.t("有人接手了委托，详情见旅志", "An errand was covered. See journal."));
    this.explore();
  }
  rest(dusk: boolean) {
    if (atSea(this.s)) return;
    this.elapse(restTime(this.s, dusk));
    this.flash = 1;
    this.say(this.t("醒来时已是 ", "Awake at ") + this.c.time);
  }
  explore() {
    const s = this.s,
      p = this.position,
      c = fogCell(p);
    const rescue = !!s.mail.pages.beam && !s.mail.pages.moored;
    const tideKey =
      Math.floor(p.x / 364) +
      "/" +
      Math.floor(p.y / 302) +
      "/" +
      this.c.slot +
      "/" +
      this.c.night +
      "/" +
      atSea(s) +
      "/" +
      rescue;
    if (tideKey !== this.tideKey) {
      this.tideKey = tideKey;
      // The flagged boat should be the only distress signal while towing Mia.
      this.finds = atSea(s) ? [] : tide(this.b, s, this.c, p).filter((f) => !rescue || f.type !== "lost");
    }
    if (this.lastCell === c) return;
    this.lastCell = c;
    if (!this.explored.has(c)) {
      this.explored.add(c);
      s.chart.push(c);
      if (s.chart.length > 14000) this.explored.delete(s.chart.shift()!);
    }
  }
  stop() {
    this.velocity = point();
    this.moving = false;
  }
  tick(dt: number, input: Point, run = false) {
    const s = this.s,
      b = this.b;
    this.ttl = Math.max(0, this.ttl - dt);
    this.flash = Math.max(0, this.flash - 2.8 * dt);
    this.cinematic = Math.max(0, this.cinematic - dt);
    if (this.cinematic && this.scene === "home") return;
    const before = this.c;
    s.mail.play += dt;
    if (!atSea(s)) s.age += dt;
    if (!atSea(s) && Math.floor(s.age * 5) !== Math.floor((s.age - dt) * 5)) {
      this.c = climate(s);
      if (before.winter !== this.c.winter || before.day !== this.c.day || before.slot !== this.c.slot)
        this.elapse(0);
    }
    if (s.mail.ride) {
      cruise(this, dt);
      this.nearest = nearest(b, s.at);
      this.explore();
      return;
    }
    if (this.line) {
      this.line.time += dt;
      if (Math.hypot(input.x, input.y) > 0.2) {
        this.line = undefined;
        this.say(this.t("已收竿", "Line stowed"));
      } else {
        if (this.line.time >= 12) this.fish();
        return;
      }
    }
    const length = Math.hypot(input.x, input.y),
      trying = length > 0.05;
    const d = point(input.x / Math.max(1, length), input.y / Math.max(1, length));
    if (trying) {
      if (s.flags.sitting) delete s.flags.sitting;
      const delta = Math.atan2(d.y, d.x) - s.heading;
      s.heading +=
        Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-(s.sailing ? 8 : 24) * dt));
    }
    this.current = s.sailing && !!currentLane(b, s.at);
    const wind = this.c.sky === "wind" ? 1 + 0.22 * Math.cos(this.c.wind - s.heading) : 1;
    const speed = s.sailing
      ? (125 + (s.flags.motor ? 20 : 0)) *
        (s.bag.sail ? 1.25 : 1) *
        (this.current ? 1.35 : 1) *
        (this.c.sky === "rain" ? 0.85 : wind)
      : 67 * (s.buff > s.age ? 1.28 : 1);
    const k = 1 - Math.exp(-dt * (s.sailing ? (trying ? 4.6 : 3.9) : 22));
    const v = this.velocity;
    v.x += (d.x * speed * (run ? 1.45 : 1) - v.x) * k;
    v.y += (d.y * speed * (run ? 1.45 : 1) - v.y) * k;
    if (!trying && Math.hypot(v.x, v.y) < 0.9) {
      this.stop();
      return;
    }
    const origin = s.at;
    // Sweep short steps so a delayed frame cannot skip the pier or a tree.
    const steps = Math.max(1, Math.ceil((dt * Math.hypot(v.x, v.y)) / 2));
    const valid = (q: Point) => {
      if (s.room) return roomFloor(q);
      if (s.sailing) return afloat(b, q, this.c.winter);
      const l = onLand(b, q);
      if (this.c.winter && iceBridge(b, q) && (!l || shore(l, q) > -3)) return true;
      return !!l && canWalk(l, q);
    };
    for (let j = 0; j < steps; j++) {
      const x = point(s.at.x + (v.x * dt) / steps, s.at.y);
      if (valid(x)) s.at = x;
      else v.x = 0;
      const y = point(s.at.x, s.at.y + (v.y * dt) / steps);
      if (valid(y)) s.at = y;
      else v.y = 0;
    }
    const moved = distance(origin, s.at);
    this.steps += moved;
    this.moving = moved > 0.01;
    if (!this.moving || s.room) return;
    if (s.sailing) s.boat = s.at;
    else {
      const l = onLand(b, s.at);
      if (l && l.key !== s.port) this.arrive(l);
    }
    this.explore();
    this.nearest = nearest(b, s.at);
    if (s.sailing && Math.hypot(s.at.x, s.at.y) > b.bounds - 14)
      this.say(this.t("外海风大，请掉头", "Strong current. Turn back."));
  }
  arrive(l: Land) {
    const s = this.s;
    s.port = l.key;
    const fresh = remember(s.seen, l.key);
    if (fresh) {
      if (s.flags["gift.compass"]) count(s.bag, "shell");
      log(s, this.c.day, l.key + ".shore");
      this.say(this.t("初次登岸 · ", "Discovered · ") + this.name(l));
    }
    if (s.goal === l.key) s.goal = "";
    updateEvents(s, this.c);
    onShore(this, l);
  }
  board() {
    const s = this.s;
    if (s.sailing || s.room || s.port === "snow" || this.line) return false;
    const l = this.land;
    if (distance(s.at, s.boat) > 48) {
      if (distance(s.at, dock(l)) > 38) return false;
      s.boat = launch(l);
    }
    s.sailing = true;
    s.at = s.boat;
    s.heading = Math.PI / 2;
    this.stop();
    count(s.stats, "sailed");
    this.nearest = l;
    return true;
  }
  beach() {
    const s = this.s;
    if (!s.sailing || s.mail.ride || s.mail.shift || this.line) return false;
    const h = landing(this.b, s.at, unlocked(s), !!s.mail.pages.sight);
    if (!h) return false;
    s.sailing = false;
    s.boat = s.at;
    s.at = h.foot;
    this.stop();
    this.arrive(h.l);
    return true;
  }
  enter(exit: boolean) {
    const s = this.s,
      l = this.land;
    if (s.sailing || s.room !== exit || l.wild || distance(s.at, exit ? point(0, 61) : door(l)) > 32)
      return false;
    s.room = !exit;
    s.at = exit ? door(l) : point(0, 42);
    this.stop();
    this.flash = 1;
    return true;
  }
  fish() {
    const s = this.s;
    if (s.mail.ride || s.mail.shift) return;
    if (!this.line) {
      if (!s.sailing && !this.targets().some((a) => a.id === "fish")) return;
      this.stop();
      this.line = cast(s, this.land, this.c);
      this.ttl = 0;
      return;
    }
    const f = this.line;
    this.line = undefined;
    const caught = reel(s, f);
    if (caught && s.flags.weekend && s.sailing && s.flags.yuCatch !== this.c.day) {
      s.flags.yuCatch = this.c.day;
      count(s.bag, "tea");
      this.say(
        this.t(...goods[f.catch]) +
          this.t(" +1 · 老余从保温壶里给你倒了杯茶。", " +1 · Yu pours you a cup of tea."),
      );
    } else
      this.say(
        caught ? "+1  " + this.t(...goods[f.catch]) : this.t("鱼溜走了，再试试", "Missed. Try again."),
      );
  }
  get canTell() {
    const m = this.moment,
      s = this.s;
    if (!m) return false;
    if (m.crossing) return s.sailing && shore(this.nearest, s.at) > 55;
    return (
      !s.sailing && !s.room && s.port === m.island && distance(s.at, add(this.land, point(60, 31))) <= 28
    );
  }
  respond(id: string) {
    if (!this.canTell) return false;
    const next = advance(this.b.world, this.story, id);
    if ("retry" in next) {
      this.say(this.english ? "Try the other signal." : next.retry || "再试一次");
      return false;
    }
    const prev = this.story.current;
    this.story = next.next;
    this.s.story = this.story.progress;
    const m = this.moment;
    if (m && !m.crossing && m.island !== this.s.port) this.s.goal = m.island;
    if (prev.moment?.id !== m?.id && m?.id === "end") count(this.s.bonds, this.land.zone);
    return true;
  }
  targets(): Near[] {
    const s = this.s,
      t = this.t,
      l = this.land,
      c = this.c,
      out: Near[] = [];
    if (this.line) return [{ id: "fish", label: t("收线", "Reel in"), pos: s.at }];
    if (s.mail.ride) return [{ id: "takehelm", label: t("接手驾驶", "Take the helm"), pos: s.at }];
    const shift = shiftPoint(this);
    if (shift)
      return shift.near
        ? [{ id: "shift", label: shift.prompt, pos: shift.place }]
        : [{ id: "service", label: t("查看值班记录", "Duty log"), pos: s.at }];
    const missions = nearby(this);
    const tale = focused(this);
    if (tale && !s.sailing && !s.room) {
      const { n, pos, l: island } = waypoint(this, tale);
      if (island === l && distance(s.at, pos) <= 21)
        out.push({ id: "legend", pos, label: n === 1 ? t("制作", "Craft ") + lines(this, tale).item :
          n === 2 ? t(...actions[tale.story.tool]) : t("交谈 · ", "Talk · ") + lines(this, tale).npc });
    }
    const finish = () => [
      ...missions.filter((a) => a.priority),
      ...out,
      ...missions.filter((a) => !a.priority),
    ];
    function addTarget(id: string, label: string, pos: Point, spot?: Spot) {
      out.push({ id, label, pos, spot });
    }
    if (s.sailing) {
      const h = landing(this.b, s.at, unlocked(s), !!s.mail.pages.sight);
      if (h) addTarget("beach", t("靠岸 · ", "Land · ") + this.name(h.l), h.foot);
      if (
        l.wild &&
        !h &&
        shore(l, s.at) < 54 &&
        (l.wild === "moon" || l.wild === "snow" || l.wild === "haven")
      )
        addTarget("hint", t("辨认浅滩", "Check shallows"), l);
      for (const lane of this.b.routes) {
        const ship = ferry(lane, s.age);
        if (ship && distance(ship, s.at) < 82) {
          addTarget("trade", t("和邮船交易", "Trade with ferry"), ship);
          break;
        }
      }
      if (this.canTell) addTarget("story", t("查看水面", "Look closer"), s.at);
      const find = approach(this.finds, s.at);
      if (find) out.push({ id: "drift", label: t(...discoveries[find.type]), pos: find, find });
      addTarget("fish", t("抛竿", "Cast line"), s.at);
      return finish();
    }
    if (!s.room && l.wild !== "snow" && distance(s.at, s.boat) <= 48)
      addTarget("pier", t("登船", "Board"), s.boat);
    if (!s.room && !l.wild && onPier(l, s.at) && distance(s.at, bottleSpot(l)) <= 35)
      addTarget("bottles", t("旅人漂流瓶", "Bottle post"), bottleSpot(l));
    if (readyToPost(s) && !l.wild && distance(s.at, boxAt(l)) <= 22) {
      const dest = s.mail.packet?.packed && current(this)?.to === l;
      addTarget("postbox", dest ? t("投递邮包", "Post parcel") : t("湖畔邮局", "Lake post"), boxAt(l));
    }
    if (s.room && l.key === "home" && distance(s.at, point(0, -36)) <= 24)
      addTarget("cabin", t("小屋布置", "Furnish cabin"), point(0, -36));
    if (!s.room && l.key === "home" && distance(s.at, add(l, point(40, 86))) <= 20)
      addTarget(
        "seat",
        s.mail.pages.sunday ? t("和老余聊聊", "Talk to Yu") : t("坐在长椅上", "Sit on bench"),
        add(l, point(40, 86)),
      );
    if (!s.room && !atSea(s) && distance(s.at, fairPoint(l)) <= 24) {
      const fair = today(c).find((f) => f.key === l.key);
      if (fair) addTarget("festival", t(...line(fair.name)), fairPoint(l));
    }
    if (!s.room && distance(s.at, eventPoint(l)) <= 25) {
      const a = deal(s, c, l.key);
      if (a) addTarget("incident", t(...a.title), eventPoint(l));
    }
    const readingRoom=atHall(this);
    if(readingRoom)addTarget("hall",hallName(readingRoom,t),add(l,hallSite));
    const npc = resident(l, c);
    if (npc && npc.inside === s.room && distance(s.at, npc.pos) <= 27)
      addTarget("npc", t("交谈 · ", "Talk · ") + who(l.zone, t), npc.pos);
    if (!s.room && ["home", "snow", "marsh"].includes(l.key)) {
      const a = animal(l, s.age);
      if (distance(a, s.at) < 22)
        addTarget("animal", l.key === "home" ? t("摸摸小猫", "Pet cat") : t("观察", "Observe"), a);
    }
    for (const o of s.room ? roomSpots(l.key) : l.spots) {
      const p = s.room ? o : add(l, o);
      if (
        Math.abs(p.x - s.at.x) > 41 ||
        distance(s.at, p) > (o.kind === "fish" ? 36 : o.kind === "article" ? 18 : 27)
      )
        continue;
      if (o.kind === "pier" && (l.wild === "snow" || out.some((a) => a.id === "pier"))) continue;
      const yieldId = harvest(s, l, o, c);
      let label = "";
      if (yieldId) label = t("采集 · ", "Pick · ") + t(...goods[yieldId]);
      else if (o.entry) label = o.entry.legend ? "✦ " + o.entry.title : o.entry.title;
      else if (o.kind === "door") label = t("进入", "Enter ") + t(...building[l.zone]);
      else if (o.kind in interactionLabels) {
        const [cn, en] = interactionLabels[o.kind as keyof typeof interactionLabels];
        label = t(cn, en);
        if (o.kind === "pier" && distance(s.at, s.boat) > 48) label = t("召船到栈桥", "Call boat to pier");
      }
      if (label) addTarget(o.kind, label, p, o);
    }
    if (
      !s.room &&
      distance(s.at, dock(l)) <= 32 &&
      !atSea(s) &&
      servicesFor(s, this.b).some((r) => r.from === l.key || r.to === l.key)
    )
      addTarget("ferry", t("搭乘班船", "Ride ferry"), dock(l));
    out.sort((a, b) => distance(s.at, a.pos) - distance(s.at, b.pos));
    if (s.mail.packet?.guide) {
      const order = current(this),
        packed = s.mail.packet.packed;
      const i = out.findIndex((a) =>
        packed ? a.id === "postbox" && l === order?.to : !!a.spot?.entry && a.spot.entry === order?.e,
      );
      if (i >= 0) return [...out.splice(i, 1), ...finish()];
    }
    const pin=destination(this);
    if(pin){
      const i=out.findIndex(a=>a.spot?.entry===pin);
      if(i>=0)return [...out.splice(i,1),...finish()];
    }
    return finish();
  }
  gather(o: Spot) {
    const s = this.s,
      l = this.land,
      item = harvest(s, l, o, this.c);
    if (!item || s.sailing || s.room || !l.spots.includes(o) || distance(add(l, o), s.at) > 27)
      return false;
    s.taken[o.key] = this.c.day;
    const n =
      (item === "berry" && l.wild === "orchard") || (item === "wood" && this.c.season === 2) ? 2 : 1;
    count(s.bag, item, n);
    count(s.stats, "gathered");
    this.say("+" + n + "  " + this.t(...goods[item]));
    return true;
  }
}
