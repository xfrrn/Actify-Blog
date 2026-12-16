// Keep this predicate in sync with isNote(). Only callers below supply SQL expressions.
export function noteSql(
  source: "data->lang" | "coalesce(data->'zh',data->'en')" | "snapshot",
) {
  const post = "(" + source + ")";
  const marker = "^(短记|随笔|notes?|moments)$";
  return `(coalesce(${post}->>'note','false')='true'
    OR btrim(coalesce(${post}->>'category','')) ~* '${marker}'
    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(${post}->'tags') tag WHERE btrim(tag) ~* '${marker}'))`;
}
