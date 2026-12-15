import { advance, voyage, replay, englishPlace } from "../src/lib/world/voyages.ts";
import { actors, translate, trophy } from "../src/lib/world/language.ts";
import { commission } from "../src/lib/world/followups.ts";
import { portrait } from "./art.mjs";
import { makeStage } from "./stage.mjs";

export function createPlayer({ icon, xml, commit, leave, confirmChange, english = false, reader = false }) {
  const $ = (id) => document.getElementById(id);
  const t = (cn, en) => (english ? en : cn);
  let run,
    world,
    busy = false;
  const stage = makeStage($("stage"), (quiet) => {
    const label = quiet ? t("开启动画", "Enable motion") : t("减少动态效果", "Reduce motion");
    $("player").classList.toggle("still", quiet);
    $("motion").innerHTML = icon(quiet ? "Play" : "Pause");
    $("motion").setAttribute("aria-label", label);
    $("motion").title = label;
  });
  const locationOf = (m) => {
    if (m?.crossing) return t("湖心航道", "Open Water");
    const name = world.islands.find((i) => i.key === (m?.island || "home")).name;
    return english ? englishPlace(name) : name;
  };
  const localized = (m) => (english && m ? translate(m, run.opening, world) : m);
  function lock(value) {
    busy = value;
    $("dialogue").hidden = value;
    $("passage").hidden = !value;
    if (!reader) $("studio").disabled = value;
    $("journal").disabled = value;
    $("dialogue").inert = value;
    $("player").setAttribute("aria-busy", String(value));
  }
  function show() {
    lock(false);
    const { current, opening, progress } = run;
    const m = localized(current.moment),
      place = locationOf(m);
    $("player").dataset.scene = m?.id || "empty";
    $("location").innerHTML = icon("MapPin") + xml(place);
    $("stage").setAttribute("aria-label", place + " · " + (m?.title || ""));
    const chapter = m?.chapter || t("第一趟航行", "First voyage");
    const heading = m?.title || t("小屋在等第一封信", "Waiting for the first letter");
    const text =
      m?.words ||
      (reader
        ? t(
            "湖面很静。等第一篇文章或作品送到码头，摆渡人就能带你一起出发。",
            "The lake is quiet. We’ll set sail as soon as the first story or project reaches the pier.",
          )
        : "这个存档还没有公开内容。进入创作模式，模拟发布一篇文章，或切换到「10 条」存档试试。");
    const actor = m?.actor || "player";
    const order = [...new Set(opening.moments.map((e) => e.chapter))];
    const number = order.indexOf(current.moment?.chapter) + 1;
    const count = progress.book?.visits.length || 0;
    const letterNo = count + (m?.id === "end" ? 0 : 1);
    const counter =
      m?.key === "festival"
        ? ""
        : number && order.length > 1
          ? t("第 " + number + " 幕", "Act " + number)
          : !number && m && progress.book && letterNo
            ? t("第 " + letterNo + " 封", "Letter " + letterNo)
            : "";
    const choices = m?.actions || [];
    const buttons = choices
      .map(
        (c) =>
          `<button data-choice="${c.id}" class="${choices.length === 1 ? "primary" : "answer"}"><span>${xml(c.label)}</span>${icon(choices.length === 1 ? "ArrowRight" : "ChevronRight")}</button>`,
      )
      .join("");
    const record =
      m?.id === "end"
        ? `<button class="${buttons ? "outline" : "primary"}" id="finish-book">${icon("BookOpen")}${buttons ? t("旅途记录", "Journal") : t("翻看旅途记录", "Read journal")}</button>`
        : "";
    const empty = m
      ? ""
      : reader
        ? `<a class="primary back-link" href="/">${t("回到湖畔小屋", "Back home")}${icon("ArrowRight")}</a>`
        : '<button class="primary" id="create-first">进入创作模式</button>';
    const wait =
      reader && m?.id === "end" && !buttons
        ? `<a class="outline back-link" href="${english ? "/world" : "/zh/world"}">${icon("RotateCcw")}${t("查看新来信", "Check mail")}</a>`
        : "";
    $("dialogue").innerHTML = `<div class="speaker">
        <div class="portrait"></div>
        <div class="line-title"><div class="speaker-name">${actors[actor][Number(english)]}</div><h2>${xml(heading)}</h2></div>
        <span class="chapter">${counter ? "<span>" + counter + "</span>" : ""}${xml(chapter)}</span>
      </div>
      <p class="speech">${run.interrupted ? t("原来的内容已变更，旅程会从这里继续。", "The original story has changed. Resume here. ") : ""}${xml(text)}</p>
      ${wait ? `<p class="mail-status">${t("今天的信都读完了。博客更新后，再来看看吧。", "No unread letters. Come back after the next post or project update.")}</p>` : ""}
      ${m?.quote ? `<blockquote class="letter" lang="${m.id === "tool" || m.id === "letter" ? t("en", "fr") : t("zh-CN", "en")}">${icon("ScrollText")}<span>${xml(m.quote)}</span></blockquote>` : ""}
      <p id="try-again" hidden role="alert"></p>
      <div class="responses ${m?.id === "sort" ? "chapters" : m?.id === "end" ? "ending" : ""}">${record}${buttons}${empty}${wait}</div>`;
    const face = portrait(actor);
    face.setAttribute("aria-hidden", "true");
    $("dialogue").querySelector(".portrait").append(face);
    $("dialogue").scrollTop = 0;
    if ($("finish-book")) $("finish-book").onclick = journal;
    if ($("create-first")) $("create-first").onclick = creator;
    for (const button of $("dialogue").querySelectorAll("[data-choice]")) {
      button.onclick = (e) => {
        if (busy || !button.isConnected || (e.detail > 1 && e.pointerType === "mouse")) return;
        const result = advance(world, run, button.dataset.choice);
        if (result.retry) {
          $("try-again").textContent =
            m.actions.find((c) => c.id === button.dataset.choice)?.retry || result.retry;
          $("try-again").hidden = false;
          button.setAttribute("aria-invalid", "true");
          button.scrollIntoView({ block: "nearest" });
          return;
        }
        transition(result, e.detail === 0);
      };
    }
  }
  function transition(result, keyboard) {
    const next = result.next.current,
      current = run.current;
    const sail = next.distance !== current.distance;
    const reaction = {
      ducks: "等小鸭跟上，再划去",
      rain: "盖好书箱，冒雨划去",
      paper: "收好纸船，继续去",
      meteor: "画好星图，继续去",
    }[current.moment.crossing];
    const completion = current.moment.id === "task";
    const titles = {
      docked: t("灯塔亮了，邮船正在靠岸", "The light is on. Mia is coming in."),
      bound: t("小禾正在装订手稿", "Binding the book"),
      translated: t("正在翻译船长的信", "Translating the message"),
      invite: t("展开信纸", "Opening the letter"),
      task: t("来到栈桥边", "At the pier"),
      end: completion
        ? t("大家一起动手", "Working together")
        : next.decor === "lantern"
          ? t("大家一起挂起了灯笼", "Hanging the lanterns")
          : next.decor
            ? t("萤火灯一盏盏亮了起来", "Lighting the firefly lamps")
            : t("送到了", "Delivered"),
    };
    const title =
      next.moment.key === "festival"
        ? t("远处亮起了第一盏船灯", "Lanterns on the horizon")
        : next.moment.crossing
          ? run.progress.book
            ? t("小船划到了湖心", "Out on the lake")
            : t("接过书箱，划向湖心", "Carrying the books across the lake")
          : sail
            ? t(reaction || "正在驶向", "Sailing to ") + locationOf(next.moment)
            : titles[next.moment.id] || t("已完成", "Done");
    $("passage").innerHTML = icon(sail ? "Ship" : "Sparkles") + "<span>" + xml(title) + "</span>";
    $("stage").setAttribute("aria-label", title);
    if (sail) $("location").innerHTML = icon("Waves") + t("星落湖", "Starfall Lake");
    lock(true);
    stage.move(next, () => {
      run = result.next;
      commit(run.progress, result.label, locationOf(next.moment) + " · " + next.moment.title);
      show();
      if (keyboard) $("dialogue").querySelector("[data-choice],button")?.focus({ preventScroll: true });
    });
  }
  function source(e) {
    const kind =
      e.kind === "project"
        ? t("作品", "Project")
        : e.kind === "note"
          ? t("短记", "Note")
          : t("文章", "Post");
    const text = kind + " · " + xml(e.title);
    if (!reader) return "<p>" + text + "</p>";
    const prefix =
      e.kind === "project"
        ? "/projects/"
        : (english ? e.languages.includes("en") : !e.languages.includes("zh"))
          ? "/blog/"
          : "/zh/blog/";
    return `<p><a href="${prefix + encodeURIComponent(e.slug)}">${text} ↗</a></p>`;
  }
  function journal() {
    if (busy) return;
    const { opening, current, progress } = run;
    const seen = opening.moments.slice(0, current.index + 1);
    const chapters = [...new Set(seen.map((m) => m.chapter))];
    const why = {
      call: t(
        "出海文章关联了已上线的翻译作品，因此船长的来信可以在工坊翻译。",
        "A published post links to the translation tool at the workshop.",
      ),
      sort: t(
        "同一系列的两篇文章带有不同的章节编号，决定了手稿的装订顺序。",
        "The chapter numbers determine the binding order.",
      ),
      party: t("生活短记让岛上的邻居们有了聚会的理由。", "A note brought the neighbors together."),
    };
    const cards = chapters.map((name) => {
      const part = seen.filter((e) => e.chapter === name);
      const through = part.at(-1),
        last = localized(through);
      const explanation = part.map((e) => why[e.id]).find(Boolean);
      const title =
        through.crossing && through !== current.moment
          ? through.crossing === "ducks"
            ? t("邮船靠岸了，小鸭也追上了妈妈", "The duckling caught up.")
            : t("邮船靠岸了，书箱平安躲过了阵雨", "The books stayed dry.")
          : last.title;
      return `<section class="log-entry"><h3>${xml(last.chapter)}</h3><p>${xml(
        part
          .map(locationOf)
          .filter((place, i, path) => place !== path[i - 1])
          .join(" → "),
      )}</p>
        <b>${xml(title)}</b>
        <details><summary>${t("故事用到了哪些内容？", "Behind this story")}</summary>${explanation ? "<p>" + explanation + "</p>" : ""}
        ${through.sources.map(source).join("")}</details>
        </section>`;
    });
    const visits = current.visits || [];
    const byID = new Map(world.items.map((e) => [e.id, e]));
    if (["invite", "crossing", "task"].includes(current.moment?.id) && run.job) {
      cards.unshift(
        `<section class="log-entry"><h3>${t("手上的来信", "In progress")}</h3>${current.moment.sources.map(source).join("")}</section>`,
      );
    }
    $("pages").innerHTML = cards.join("") || t("第一封来信还在路上。", "Your first letter is on its way.");
    let cursor = visits.length;
    function more() {
      const stop = Math.max(0, cursor - 12);
      $("older")?.remove();
      const rows = [];
      while (cursor > stop) {
        const v = visits[--cursor],
          e = byID.get(v.id),
          s = commission(v, { ...e, status: v.status }, english, false);
        rows.push(
          `<section class="log-entry"><h3>${xml(s.chapter)}</h3><b>${xml(v.pick === "warm" ? s.one : s.two)}</b>${source(e)}</section>`,
        );
      }
      $("letters").insertAdjacentHTML(
        "beforeend",
        rows.join("") +
          (cursor
            ? `<button id="older" class="outline">${t("更早的来信", "Earlier letters")}</button>`
            : ""),
      );
      if (cursor) $("older").onclick = more;
    }
    if (visits.length) {
      $("pages").insertAdjacentHTML("afterbegin", '<div id="letters"></div>');
      more();
    }
    if (progress.found.length)
      $("pages").insertAdjacentHTML(
        "afterbegin",
        `<div class="collection">${progress.found.map((v) => "<span>" + xml(english ? trophy(v) : v) + "</span>").join("")}</div>`,
      );
    $("replay").disabled = !current.index;
    $("logbook").showModal();
    $("logbook").scrollTop = 0;
  }
  $("replay").onclick = () => {
    confirmChange(
      t(
        "从头体验？将重置本次剧情和岛上的选择，地图、内容与纪念品都会保留。",
        "Start over? This resets the story and island choices. Your map and souvenirs are kept.",
      ),
      () => {
        $("logbook").close();
        run = voyage(world, replay(run.progress), english);
        commit(run.progress, "重新启程", "从湖畔小屋出发");
        stage.open(world, run.story, run.current);
        show();
      },
    );
  };
  function creator() {
    if (busy || reader) return;
    stage.close();
    $("player").hidden = true;
    document.body.classList.remove("playing");
    leave();
  }
  $("motion").onclick = () => stage.toggle();
  if (!reader) $("studio").onclick = creator;
  $("journal").onclick = journal;
  return {
    open(model, p) {
      world = model;
      run = voyage(world, p, english);
      if (!reader) document.body.classList.add("playing");
      $("player").hidden = false;
      window.scrollTo({ top: 0, behavior: "instant" });
      stage.open(world, run.story, run.current);
      show();
    },
    destroy() {
      stage.destroy();
    },
  };
}
