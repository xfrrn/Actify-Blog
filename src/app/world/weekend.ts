import { inviteYu, keeps, quote } from "@/lib/world/open/sunday";
import type { Lake } from "@/lib/world/open/simulation";
import type { Panel } from "./visits";
export function album(g: Lake): Panel {
  const { s, t } = g,
    keys = keeps(s);
  const tip = s.flags.weekend
    ? t(
        "我带了茶。沿途靠岸，每座岛我都画一张寄给你。回到小屋，就算到家了。",
        "I brought tea. I’ll sketch each island we land on. Our trip ends when we return home.",
      )
    : t(
        "去小屋前的长椅找老余。带他去走走，沿途靠岸，他会把看到的景色画下来。",
        "Visit Yu at the bench outside your cabin. Take him out and he’ll draw the shores you visit.",
      );
  return {
    title: t("老余的明信片", "Postcards from Yu") + " · " + keys.length + "/18",
    body: tip,
    options: keys
      .sort((a, b) => s.flags["sketch." + b] - s.flags["sketch." + a])
      .map((k) => {
        const land = g.b.lookup.get(k)!,
          day = s.flags["sketch." + k];
        return {
          label: g.name(land),
          detail: t("第 ", "Day ") + day + t(" 天", ""),
          do(): Panel {
            return {
              kind: "tale",
              speaker: "old",
              overline: t("老余 · 第 ", "Yu · Day ") + day + t(" 天", ""),
              title: g.name(land),
              card: { land, day },
              body: t(...quote(k)),
              options: [{ label: t("翻看其他明信片", "Other postcards"), do: () => album(g) }],
            };
          },
        };
      }),
  };
}
export function bench(g: Lake): Panel {
  const { t, s } = g;
  return {
    kind: "tale",
    speaker: "old",
    title: t("周日的约定", "Our Sunday plans"),
    body: s.flags.weekend
      ? t("东西都在船上了。想去哪儿，你说了算。", "The boat’s packed. You pick where we go.")
      : s.mail.pages.share === 1
        ? t(
            "你说要和我钓鱼的。鱼竿都带了，我还泡了一壶茶。",
            "You promised to take me fishing. I’ve packed two rods and tea.",
          )
        : t(
            "你答应过让我当一回乘客。让我坐船头吧，看得远些。",
            "You promised me a ride. May I sit at the bow for the view?",
          ),
    options: [
      {
        label: s.flags.weekend ? t("今天留在家里", "Stay home today") : t("一起出航", "Take Yu along"),
        detail: t("去栈桥开船，沿途停靠收明信片。", "Set off at the pier and land for postcards."),
        do() {
          if (s.flags.weekend) delete s.flags.weekend;
          else inviteYu(g);
        },
      },
      { label: t("翻看明信片", "See postcards"), do: () => album(g) },
      { label: t("再坐一会儿", "Stay a little longer"), do: () => undefined },
    ],
  };
}
