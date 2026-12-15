// Positions are private to this browser and independent of account bookmarks.
const list = "actify:recent:v1";
const max = 12;
const valid = /^reading:[a-z0-9-]{1,100}:(?:zh|en)$/;
export function recentPositions(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(list) || "[]");
    if (Array.isArray(data))
      return [
        ...new Set(
          data.filter(
            (s): s is string =>
              typeof s === "string" && valid.test(s) && Number(localStorage.getItem(s)) > 150,
          ),
        ),
      ].slice(0, max);
  } catch {}
  return [];
}
export function savePosition(key: string, position: number) {
  try {
    if (!valid.test(key)) {
      // Projects retain the original, independent per-page position.
      localStorage.setItem(key, String(position));
      return;
    }
    const previous = recentPositions().filter((k) => k !== key);
    if (position > 150) {
      localStorage.setItem(key, String(position));
      previous.unshift(key);
    } else localStorage.removeItem(key);
    for (const expired of previous.slice(max)) localStorage.removeItem(expired);
    localStorage.setItem(list, JSON.stringify(previous.slice(0, max)));
  } catch {}
}
export function clearPositions() {
  try {
    for (const key of recentPositions()) localStorage.removeItem(key);
    localStorage.removeItem(list);
  } catch {}
}
