# Hebrew URL 结构说明

## 现状（2026 年 12 月起）

Hebrew (`he`) 页面使用和其他语言完全相同的 URL 结构，不再使用 `israel-` 前缀。

- 首页：`/he`
- About：`/he/about`
- Contact：`/he/contact`
- Contact thank-you：`/he/contact/thank-you`
- Privacy / Legal notice：`/he/privacy`、`/he/legal-notice`
- 产品列表：`/he/products`
- 产品分类：`/he/products/<category>`
- 产品详情：`/he/products/<category>/<slug>`
- Insight 列表：`/he/insight`
- Insight 分类：`/he/insight/<category>`
- Insight 详情：`/he/insight/<category>/<slug>`
- 视频：`/he/videos/<slug>`（一直如此）

## Slug 规则

Hebrew 和其他语言一样：

- 新的 Hebrew 翻译使用英文 slug。
- 已有的产品翻译保留自己的 slug，英文 slug 改名时不跟着改。
- 文章的所有语言都使用英文 slug。
- **不要再给 Hebrew slug 加 `israel-` 前缀**（CMS、翻译脚本、手动 SQL 都一样）。

数据库里原来带前缀的 Hebrew slug（180 个产品、23 篇文章）已去掉前缀，旧 slug 写入 `product_slug_history` / `article_slug_history`。

## 旧 URL 兼容

2026 年 6 月 29 日到 12 月，Hebrew 页面使用 `israel-` 风格路径（`/he/israel-home`、`/he/israel-products/israel-<category>/israel-<slug>` 等）。

这些旧地址由 `src/middleware.ts` 一步 308 永久跳转到新地址：每个路径段去掉 `israel-` 前缀，`/he/israel-home` 跳到 `/he`。只处理第一段是旧 Hebrew 版块（`israel-home`、`israel-about`、`israel-contact`、`israel-privacy`、`israel-legal-notice`、`israel-products`、`israel-insight`）的路径；规则在 `src/lib/public-paths.ts` 的 `currentHebrewPath()`。

## 实现位置

- `src/lib/public-paths.ts`：所有语言共用同一套路径；`currentHebrewPath()` 负责旧地址。
- `src/middleware.ts`：旧 `israel-` 地址的 308 跳转。
- `src/app/[locale]/israel-*` 路由已删除，Hebrew 使用普通路由渲染。
- `next.config.ts`：删除了旧的 `/he` → `/he/israel-home` 等跳转。

canonical、hreflang、sitemap、JSON-LD 和内部链接都输出新的 `/he/...` 地址。

## 验证

- `npm test`
- `npm run typecheck`
- `npm run build`
