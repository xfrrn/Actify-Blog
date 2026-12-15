import type { Moment, Story } from "./story.ts";
import { englishPlace } from "./voyages.ts";
import type { World } from "./engine.ts";

export const actors = {
  keeper: ["阿岚 · 守塔人", "Lan · Lighthouse keeper"],
  captain: ["米娅 · 邮船船长", "Mia · Captain"],
  maker: ["阿川 · 工坊主人", "Chuan · Maker"],
  librarian: ["小禾 · 图书管理员", "He · Librarian"],
  reader: ["小满 · 读者", "Man · Reader"],
  player: ["你 · 摆渡人", "You · Ferryman"],
};
const chapters: Record<string, string> = {
  接邮船进港: "The mail boat",
  装订新书: "The bookbindery",
  树下的读书会: "The reading tree",
  第一趟送件: "First delivery",
};
const trophies: Record<string, string> = {
  港口明信片: "Harbor postcard",
  借书卡: "Library card",
  灯笼书签: "Lantern bookmark",
  萤火书签: "Firefly bookmark",
  摆渡纪念章: "Ferryman badge",
  开店铜钥匙: "Shop key",
  续章丝带: "Reading ribbon",
  工坊灯芯: "Lamp wick",
  星图碎片: "Star chart",
  夜市铜币: "Market coin",
  岸边花种: "Flower seeds",
  湖畔邮票: "Lake stamp",
  借书标签: "Book label",
  湖景相片: "Lake photo",
};
trophies["纸船书签"] = "Paper boat bookmark";
trophies["流星拓片"] = "Meteor sketch";
trophies["归航船灯"] = "Homecoming lantern";
export const trophy = (name: string) => trophies[name] || name;

// Keep the exact same checkpoint IDs, destinations and source bindings in both languages.
export function translate(m: Moment, s: Story, w: World): Moment {
  const chapter = chapters[m.chapter];
  if (!chapter) return m; // Continuations were already composed for this language.
  const [a, b] = m.sources;
  const place = (key?: string) => englishPlace(w.islands.find((i) => i.key === key)?.name || "");
  const dock = place(s.harbor),
    delivery = place(s.library || s.garden);
  const crossing = s.moments.find((e) => e.crossing)?.crossing;
  const arrival =
    crossing === "ducks"
      ? "I saw the duckling catch up! "
      : crossing === "rain"
        ? "Not one page got wet! "
        : "";
  const labels: Record<string, string> = {
    pier: "Light the jetty",
    beacon: "Light the tower",
    lantern: "Hang lanterns",
    firefly: "Set out firefly lamps",
    letter: "Open the new letter",
    homecoming: "Follow the lights home",
  };
  const page = (source: typeof a) => "Chapter " + source.chapter + " · " + source.title;
  const letter = "Mon bateau est plein de livres. Éclairez le quai en eau profonde, s’il vous plaît.";
  const phrases: Record<string, [string, string, string?, string?]> = {
    call: [
      "A mail boat lost in the fog",
      "Ferryman, can you help? Mia is bringing books across the lake. She sent a message in French, but I can’t read it.",
      "Collect the letter at " + dock,
    ],
    letter: [
      "A message from the captain",
      "Chuan built a translation tool at the workshop. Can you find out what Mia needs?",
      "Take it to " + place(b?.island),
      letter,
    ],
    tool: [
      "Put the letter on the workbench",
      "My tool, “" + b?.title + "”, can translate this line for you.",
      "Translate the message",
      letter,
    ],
    translated: [
      "She needs deep water",
      "Those books are heavy. Take this back to Lan, who knows the harbor well.",
      "Take the message to Lan",
      "My boat is full of books. Please light the deep-water dock.",
    ],
    signal: [
      "Guide the mail boat in",
      "Small boats use the shallow jetty. The channel below the tower is deep. Which light should we turn on?",
      undefined,
      "The captain needs deep water.",
    ],
    docked: [
      "The mail boat is in!",
      delivery
        ? "I saw your light! Will you take this crate of books to " + delivery + "?"
        : "Your light showed me the way. Keep this postcard from the harbor.",
      delivery ? "Take the crate to " + delivery : "Keep the postcard",
    ],
    crossing:
      crossing === "ducks"
        ? [
            "One duckling fell behind",
            "A family of ducks is crossing. Our wake could push the last one away.",
            "Lift the oar and wait",
          ]
        : [
            "Rain on the books",
            "Rain is dripping through a crack in the lid. There’s a tarp under your seat.",
            "Cover the crate",
          ],
    parcel: [
      "Manuscripts for the bindery",
      "You ferry parcels across the lake. The librarian needs both parts of “" +
        a.series +
        "” at " +
        place(a.island) +
        ".",
      "Take both manuscripts",
    ],
    sort: [
      "Which manuscript comes first?",
      arrival + "The pages of “" + a.series + "” got mixed up. Pick the earlier chapter.",
    ],
    bound: [
      "A new book on the shelf",
      s.garden
        ? "One copy is ready. The neighbors are waiting for another at the reading tree."
        : "Our new book is ready to borrow tomorrow.",
      s.garden ? "Take a copy to " + place(s.garden) : "Take the library card",
    ],
    invite: [
      "A book for the neighbors",
      "After writing “" + a.title + "”, Man invited the neighborhood to read. They just need a book.",
      "Deliver the book to " + place(a.island),
    ],
    party: [
      "It’s too dark to read",
      (!s.library ? arrival : "") +
        "I invited everyone after writing “" +
        a.title +
        "”. How shall we light the tree?",
    ],
    delivery: [
      "A parcel on the jetty",
      "You’re the ferryman. A reader at " + place(a.island) + " is waiting for “" + a.title + "”.",
      "Take the parcel",
    ],
    deliver: [
      "A reader at the pier",
      "I’m Man. I asked you to bring “" + a.title + "”. We can’t wait to see it.",
      "Hand over the parcel",
    ],
    end: s.garden
      ? ["A voice under the tree", "Now we can all read together. Sit down, I’ll read the first page."]
      : s.library
        ? ["Our first loan", "Man stepped onto the boat with a freshly bound book."]
        : s.harbor
          ? ["The books are ashore", "Lan carried the last crate indoors. Mia waved goodbye."]
          : ["Parcel delivered", "Man opened the parcel and shared it with friends."],
  };
  const [title, words, button, quote] = phrases[m.id];
  return {
    ...m,
    chapter,
    title,
    words:
      words +
      (m.actions.some((a) => a.id === "homecoming")
        ? " There’s a light waiting for you at the cabin."
        : ""),
    quote,
    actions: m.actions.map((c) => ({
      ...c,
      label:
        labels[c.id] || (c.id === "early" ? page(a) : c.id === "late" ? page(b) : button || "Continue"),
      retry: c.retry
        ? c.id === "pier"
          ? "The jetty is too shallow for a loaded boat. Try the deep channel."
          : "That one comes later. Look for the smaller chapter number."
        : undefined,
    })),
  };
}
