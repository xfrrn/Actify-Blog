import { ChevronDown, Rss } from "lucide-react";
import type { HomeLanguage } from "@/lib/home-language";

export default function ContactSection({
  order,
  language,
}: {
  order: number;
  language: HomeLanguage;
}) {
  const { data, copy: t, locale } = language;
  return (
    <details id="contact" className="rail-panel cabin-mail" style={{ order }}>
      <summary>
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          shapeRendering="crispEdges"
          width="52"
          height="52"
        >
          <path fill="#855056" d="M14 18h5v12h-5zM9 29h15v2H9z" />
          <path fill="#d3956b" d="M14 19h2v10h-2zM10 22h12v2H10z" />
          <path fill="#54283e" d="M4 11h2V9h2V7h15v2h3v3h2v10H4z" />
          <path fill="#e86c5d" d="M6 11h2V9h14v1h3v2h1v8H6z" />
          <path fill="#ffb67a" d="M8 9h14v2H8zM14 12h11v2H14z" />
          <path fill="#322038" d="M5 13h2v-2h4v2h2v7H5z" />
          <g className="mail-letter">
            <path fill="#ffebc1" d="M2 14h10v6H2z" />
            <path
              fill="#c57764"
              d="M2 14h2v1h2v1h2v-1h2v-1h2v2h-2v1H8v1H6v-1H4v-1H2z"
            />
          </g>
          <path fill="#783446" d="M4 18h10v3H4zM18 6h2v10h-2z" />
          <path fill="#ffcc70" d="M18 4h8v5h-8zM18 14h2v2h-2z" />
          <path
            fill="#79b68b"
            d="M4 30v-4h2v2h2v-4h2v6zM23 29v-3h2v2h2v-4h2v6h-6z"
          />
        </svg>
        <span>
          {t.contact}
          <small>{t.mailbox}</small>
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </summary>
      {data.contact.description && <p>{data.contact.description}</p>}
      {Object.entries(data.contact.social)
        .filter(([, s]) => s.url)
        .map(([key, s]) => (
          <a
            key={key}
            href={s.url}
            target={s.url.startsWith("https:") ? "_blank" : undefined}
            rel="noopener noreferrer"
          >
            <s.icon className="size-4 shrink-0" />
            {s.name}
          </a>
        ))}
      <a href={"/rss.xml?lang=" + locale}>
        <Rss className="size-4" />
        RSS
      </a>
    </details>
  );
}
