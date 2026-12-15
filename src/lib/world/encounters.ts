import type { World } from "./engine.ts";
import type { Journey } from "./story.ts";
import type { Book } from "./voyages.ts";

// Keep the four original fields readable in exported version 1 lab saves.
export type Progress = {
  mirror: string;
  lit: string;
  day: number;
  found: string[];
  journey?: Journey;
  origin?: string[];
  known?: string[];
  book?: Book;
  trail?: number;
};
export const freshProgress = (): Progress => ({ mirror: "", lit: "", day: 1, found: [] });
// The clue only exists while an article actually links to a live translation tool.
// Carry progress for the exact pair across renames and re-publications.
export function signal(world: World, token?: string) {
  const tools = new Map(
    world.items.filter((e) => e.status === "Live" && e.ability === "译文").map((e) => [e.slug, e]),
  );
  const note = world.islands
    .filter((i) => i.zone === "seo")
    .flatMap((i) => i.items)
    .find(
      (e) =>
        e.kind === "post" &&
        tools.has(e.project) &&
        (!token || token === e.id + "/" + tools.get(e.project)!.id),
    );
  if (!note) return;
  const tool = tools.get(note.project)!;
  return { note, tool, token: note.id + "/" + tool.id };
}
export function beacon(world: World, progress: Progress) {
  const s = signal(world, progress.lit);
  return s && s.token === progress.lit ? s.note.island : "";
}
