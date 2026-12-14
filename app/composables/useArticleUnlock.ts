type ArticleUnlockTarget = {
  slug: string
  title: string
  path: string
}

export const useArticleUnlock = () => useState<ArticleUnlockTarget | null>('article-unlock', () => null)
