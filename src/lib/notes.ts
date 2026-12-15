// Legacy short entries were tagged before the editor had a dedicated note switch.
export function isNote(post: { note?: boolean; category: string; tags: string[] }) {
  return (
    post.note ||
    [post.category, ...post.tags].some((k) => /^(短记|随笔|notes?|moments)$/i.test(k.trim()))
  );
}
