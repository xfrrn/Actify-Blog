import FeedbackForm from "@/components/home/feedback-form";
import { getLanguage } from "@/lib/server-language";
import { getPublishedFeedback } from "@/lib/feedback";

export default async function FeedbackSection() {
  const { copy: t, locale, hidden } = await getLanguage();
  const feedback = hidden.includes("publicLetters")
    ? []
    : await getPublishedFeedback();
  return (
    <section id="feedback" aria-labelledby="feedback-title">
      <div className="lake-title">
        <h2 id="feedback-title">{t.feedbackTitle}</h2>
      </div>
      <div className="letter-paper">
        <p
          id="feedback-description"
          className="mt-3 text-sm leading-relaxed text-muted-foreground"
        >
          {t.feedbackDescription}
        </p>
        <FeedbackForm t={t} showSearch={!hidden.includes("searchField")} />
      </div>
      {feedback.length > 0 && (
        <div className="mt-8 border-t pt-6">
          <h3 className="text-base font-semibold">{t.feedbackPublished}</h3>
          <ul className="mt-4 divide-y">
            {feedback.map((item) => {
              const dateTime = item.created_at.includes("T")
                ? item.created_at
                : `${item.created_at.replace(" ", "T")}Z`;
              return (
                <li key={item.id} className="py-4 first:pt-0">
                  <p
                    lang={item.locale === "zh" ? "zh-CN" : "en"}
                    className="whitespace-pre-wrap break-words text-sm leading-relaxed"
                  >
                    {item.pain_point}
                  </p>
                  <time
                    dateTime={dateTime}
                    className="mt-2 block text-xs text-muted-foreground"
                  >
                    {new Date(dateTime).toLocaleDateString(
                      locale === "zh" ? "zh-CN" : "en-US",
                      {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      },
                    )}
                  </time>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
