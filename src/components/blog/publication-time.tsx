import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/utils";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Shanghai",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dates = {
  zh: new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    dateStyle: "long",
  }),
  en: new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    dateStyle: "long",
  }),
};

export function PublicationTime({
  at,
  date,
  locale,
  label,
}: {
  at?: string;
  date?: string;
  locale: Locale;
  label?: boolean;
}) {
  if (!at)
    return date ? (
      <time dateTime={date}>{formatDate(date, locale)}</time>
    ) : null;
  const instant = new Date(at);
  const published = locale === "zh" ? "发布于" : "Published";
  const display = dates[locale].format(instant) + " " + clock.format(instant);
  return (
    <time
      className="publication-time"
      dateTime={instant.toISOString()}
      title={
        published + " " + display + (locale === "zh" ? " 北京时间" : " UTC+8")
      }
    >
      {label && published + " "}
      {display}
    </time>
  );
}
