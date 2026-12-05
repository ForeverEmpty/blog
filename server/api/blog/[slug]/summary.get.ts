import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { H3Event } from "h3";
import type { AiSummarySettings, ArticleSummary } from "~~/shared/types/aiSummary";
import { articleFilePath, isArticlePublic, parseArticleMarkdown } from "../../../utils/adminStorage";
import { readAiSummarySettings } from "../../../utils/aiSummarySettings";

type StoredSummary = Omit<ArticleSummary, "cached"> & {
  contentHash: string;
};
type GeneratedSummary = Pick<ArticleSummary, "paragraphs" | "sections">;

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const readArticleMarkdown = async (slug: string) => {
  const markdownPath = articleFilePath(slug);

  try {
    return await readFile(markdownPath, "utf8");
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: "Article Markdown Not Found",
    });
  }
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

const summaryTextEntries = (value: unknown): string[] => (
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean)
    : []
);

const parseSummaryJson = (content: string): GeneratedSummary => {
  const jsonText = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const parsed = JSON.parse(jsonText) as Partial<GeneratedSummary> | null;
  const paragraphs = summaryTextEntries(parsed?.paragraphs);

  if (!paragraphs.length) {
    throw new Error("Invalid AI summary JSON");
  }

  return {
    paragraphs,
    sections: summaryTextEntries(parsed?.sections).slice(0, 5),
  };
};

const generateSummary = async ({
  markdown,
  title,
  description,
  sections,
  config,
  apiKey,
}: {
  markdown: string;
  title: string;
  description: string;
  sections: string[];
  config: AiSummarySettings;
  apiKey: string;
}) => {
  const isOpenAi = new URL(config.endpoint).hostname === "api.openai.com";
  const isGpt55 = /^gpt-5\.5(?:-\d{4}-\d{2}-\d{2})?$/.test(config.model);
  const response = await $fetch<ChatCompletionResponse>(config.endpoint, {
    method: "POST",
    redirect: "error",
    retry: 0,
    timeout: 30_000,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: {
      model: config.model,
      temperature: config.temperature ?? undefined,
      ...(isOpenAi ? { max_completion_tokens: config.maxTokens } : { max_tokens: config.maxTokens }),
      ...(isOpenAi && isGpt55 ? { reasoning_effort: "none" } : {}),
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "你是一个中文博客文章摘要助手。",
            "只根据用户提供的 Markdown 内容总结，不添加文章没有出现的信息。",
            "用完整句子写成自然段。短文用一段，内容较多时按主题分段，段落之间自然衔接。",
            "总结正文只写连贯的纯文本，不使用小标题、条目编号、项目符号或 Markdown。",
            "输出严格 JSON，不要代码块。格式：{\"paragraphs\":[\"第一个完整段落\",\"另一个完整段落\"],\"sections\":[\"文章章节\"]}。",
            "正文篇幅根据文章调整，整体以 320 个中文字符以内为宜。sections 最多 5 个。",
          ].join("\n"),
        },
        {
          role: "user",
          content: JSON.stringify({
            title,
            description,
            detectedSections: sections,
            markdown,
          }),
        },
      ],
    },
  });
  const content = response.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("AI response is empty");
  }

  return parseSummaryJson(content);
};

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
  const markdown = await readArticleMarkdown(slug);
  const article = parseArticleMarkdown(markdown, slug);

  if (!isArticlePublic(article) || article.locked) {
    throw createError({
      statusCode: 404,
      statusMessage: "Article Markdown Not Found",
    });
  }

  const contentHash = summaryHash(markdown);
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
  let generated: GeneratedSummary;

  try {
    generated = await generateSummary({
      markdown: article.markdown,
      title,
      description,
      sections,
      config: settings,
      apiKey,
    });
  } catch (error) {
    const upstreamStatus = (error as { statusCode?: number } | null)?.statusCode;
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
