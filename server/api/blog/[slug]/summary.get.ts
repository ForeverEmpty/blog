import { createHash } from "node:crypto";
import type { H3Event } from "h3";
import type { AiSummarySettings, ArticleSummary } from "~~/shared/types/aiSummary";
import { getHttpErrorStatus } from "~~/shared/utils/httpError";
import { generateAiSummary } from "../../../utils/aiSummaryGeneration";
import { readAiSummarySettings } from "../../../utils/aiSummarySettings";
import { readReadableArticleSource } from "../../../utils/publicArticles";

type StoredSummary = Omit<ArticleSummary, "cached"> & {
  contentHash: string;
};

const summaryHash = (input: string) => (
  createHash("sha256").update(input).digest("hex").slice(0, 24)
);

const generationSettingsKey = ({ endpoint, model, temperature, maxTokens }: AiSummarySettings) => (
  JSON.stringify(["paragraphs-v1", endpoint, model, temperature, maxTokens])
);

const headingTexts = (body: string) => (
  [...body.matchAll(/^#{2,3}\s+(.+)$/gm)]
    .map((match) => (match[1] || "").replace(/[#*_`]/g, "").trim())
    .filter(Boolean)
    .slice(0, 5)
);

const writeAiSummaryFailureLog = async (event: H3Event, slug: string, message: string, upstreamStatus?: number) => {
  await createAdminNotificationEvent(event, {
    source: "ai.summary.error",
    title: `AI 摘要失败：${slug || "unknown"}`,
    body: message,
    level: "danger",
    href: "admin:logs",
    hrefLabel: "查看日志",
    targetId: slug || "unknown",
    payload: {
      slug,
      upstreamStatus,
    },
  }).catch(() => {});
};

export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "no-store");
  const { settings, apiKey } = await readAiSummarySettings(event);

  if (!settings.enabled) {
    throw createError({
      statusCode: 404,
      statusMessage: "AI summary is disabled",
    });
  }

  const slug = getRouterParam(event, "slug") || "";
  const { raw, article } = await readReadableArticleSource(event, slug);
  if (article.aiSummaryDisabled) {
    throw createError({ statusCode: 404, statusMessage: "AI summary is disabled" });
  }

  const contentHash = summaryHash(raw);
  const cacheKey = `${slug}/${contentHash}-${summaryHash(generationSettingsKey(settings))}`;
  const storage = useStorage("aiSummary");
  const cached = await storage.getItem<StoredSummary>(cacheKey);

  if (cached?.contentHash === contentHash) {
    return {
      paragraphs: cached.paragraphs,
      sections: cached.sections,
      cached: true,
      generatedAt: cached.generatedAt,
    } satisfies ArticleSummary;
  }

  if (!apiKey) {
    await writeAiSummaryFailureLog(event, slug, "AI 摘要失败：未配置 API Key");

    throw createError({
      statusCode: 500,
      statusMessage: "AI summary API key is not configured",
    });
  }

  const { title, description } = article;
  const sections = headingTexts(article.markdown);
  let generated: Awaited<ReturnType<typeof generateAiSummary>>;

  try {
    generated = await generateAiSummary({
      markdown: article.markdown,
      title,
      description,
      sections,
      config: settings,
      apiKey,
    });
  } catch (error) {
    const upstreamStatus = getHttpErrorStatus(error);
    await writeAiSummaryFailureLog(event, slug, "AI 摘要失败：接口返回异常或内容无法解析", upstreamStatus);
    throw createError({ statusCode: 502, statusMessage: "AI summary provider request failed" });
  }

  const summary: StoredSummary = {
    ...generated,
    contentHash,
    generatedAt: new Date().toISOString(),
  };

  await storage.setItem(cacheKey, summary);

  return {
    paragraphs: summary.paragraphs,
    sections: summary.sections,
    cached: false,
    generatedAt: summary.generatedAt,
  } satisfies ArticleSummary;
});
