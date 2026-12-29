import { sql } from 'drizzle-orm';
import { bigint, index, jsonb, pgSchema, pgTable, text, integer, serial, boolean, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { ProductChangeAction, ProductChangeSource, ProductFieldChange } from '@/lib/product-history';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('editor'),
  status: text('status').notNull().default('pending'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

// What employees set about themselves in the CMS (My profile). Kept out of
// `users`, which the login reads whole: see drizzle/20261229024342_user_profiles.sql.
export const userProfiles = pgTable('user_profiles', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  jobTitle: text('job_title'),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  imageUrl: text('image_url').notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  ctaLink: text('cta_link'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const bannerTranslations = pgTable('banner_translations', {
  id: serial('id').primaryKey(),
  bannerId: integer('banner_id').notNull().references(() => banners.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  title: text('title'),
  subtitle: text('subtitle'),
  ctaText: text('cta_text'),
});

export const productCategories = pgTable('product_categories', {
  id: serial('id').primaryKey(),
  parentId: integer('parent_id'),
  imageUrl: text('image_url'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
});

export const categoryTranslations = pgTable('category_translations', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id').notNull().references(() => productCategories.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id').references(() => productCategories.id),
  modelNumber: text('model_number'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  tags: text('tags'),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const productTranslations = pgTable('product_translations', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  shortDescription: text('short_description'),
  fullDescription: text('full_description'),
});

export const productSlugHistory = pgTable('product_slug_history', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  oldSlug: text('old_slug').notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
});

export const productSpecifications = pgTable('product_specifications', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  specKey: text('spec_key').notNull(),
  specValue: text('spec_value').notNull(),
});

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  imageUrl: text('image_url').notNull(),
  isPrimary: boolean('is_primary').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
});

// Who changed which product, when, and what it said before: one row per product
// per save. Database triggers write it, for CMS saves and scripts alike; the app
// only reads it. It names staff, so only admins may see it, and it sits outside
// the `public` schema. Migration: drizzle/20261224021333_product_history.sql.
export const productHistorySchema = pgSchema('product_history');

export const productChanges = productHistorySchema.table('changes', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  productId: integer('product_id').notNull(),
  productName: text('product_name'),
  action: text('action').$type<ProductChangeAction>().notNull(),
  source: text('source').$type<ProductChangeSource>().notNull(),
  // The CMS account; null for a script.
  editorId: integer('editor_id'),
  // The account's name when it saved, or the name a script gave, if any.
  editorName: text('editor_name'),
  program: text('program'),
  changes: jsonb('changes').$type<ProductFieldChange[]>().notNull(),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  productIdx: index('changes_product_idx').on(table.productId, table.id.desc()),
}));

// Insight (editorial journal). Same translation pattern as products: a base
// `articles` row plus per-locale `article_translations` (unique per
// (articleId, locale); slugs unique per (locale, slug) — the routing key),
// and `article_products` linking each story to the catalog products it
// features. Tables already exist in prod Supabase via drizzle/0004_articles.sql.
export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  // Stable category key (design | craft | projects | sourcing); display
  // labels are localized via the `insight.category.*` messages.
  category: text('category').notNull().default('design'),
  coverImageUrl: text('cover_image_url'),
  thumbnailUrl: text('thumbnail_url'),
  readMinutes: integer('read_minutes').notNull().default(5),
  isFeatured: boolean('is_featured').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  publishedAt: timestamp('published_at', { mode: 'string' }).notNull().defaultNow(),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

// Light, product_translations-style routing/SEO table. The heavy article HTML
// lives in article_translation_bodies — list / index / metadata / more-stories
// never load it; only the detail page (getArticleBody) and the CMS editor read
// it. The legacy `body` column here was dropped in migration 0007.
export const articleTranslations = pgTable('article_translations', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id').notNull().references(() => articles.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  dek: text('dek'),
  author: text('author'),
});

export const articleSlugHistory = pgTable('article_slug_history', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id').notNull().references(() => articles.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  oldSlug: text('old_slug').notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
});

// Heavy article HTML, one row per translation. Only the /[locale]/insight/[slug]
// detail page loads this. PK == article_translations.id (1:1, cascade-deleted).
export const articleTranslationBodies = pgTable('article_translation_bodies', {
  articleTranslationId: integer('article_translation_id')
    .primaryKey()
    .references(() => articleTranslations.id, { onDelete: 'cascade' }),
  body: text('body'),
});

export const articleProducts = pgTable('article_products', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id').notNull().references(() => articles.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  displayOrder: integer('display_order').notNull().default(0),
});

// CMS-managed Insight categories. `key` is the stable token stored in
// `articles.category` (kept as text so the existing rows/migration stay
// untouched); display names live per-locale in the translations table with
// the usual English fallback. Migration: drizzle/0005_article_categories.sql.
export const articleCategories = pgTable('article_categories', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
});

export const articleCategoryTranslations = pgTable('article_category_translations', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id').notNull().references(() => articleCategories.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  name: text('name').notNull(),
});

export type LocalizedJson = Record<string, string>;

export const videos = pgTable(
  'videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    status: text('status').notNull().default('draft'),
    sourceType: text('source_type').notNull().default('embed'),
    videoUrl: text('video_url'),
    embedUrl: text('embed_url'),
    thumbnailUrl: text('thumbnail_url'),
    category: text('category'),
    tags: text('tags').array(),
    durationSeconds: integer('duration_seconds'),
    title: jsonb('title').$type<LocalizedJson>().notNull().default({}),
    excerpt: jsonb('excerpt').$type<LocalizedJson>().default({}),
    body: jsonb('body').$type<LocalizedJson>().default({}),
    seoTitle: jsonb('seo_title').$type<LocalizedJson>().default({}),
    seoDescription: jsonb('seo_description').$type<LocalizedJson>().default({}),
    publishedAt: timestamp('published_at', { mode: 'string' }),
    createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
  },
  (table) => ({
    statusIdx: index('videos_status_idx').on(table.status),
    publishedAtIdx: index('videos_published_at_idx').on(table.publishedAt),
    slugIdx: index('videos_slug_idx').on(table.slug),
    categoryIdx: index('videos_category_idx').on(table.category),
  }),
);

export const inquiries = pgTable('inquiries', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  company: text('company'),
  country: text('country'),
  productInterest: text('product_interest'),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  isReplied: boolean('is_replied').notNull().default(false),
  recipientUserId: integer('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
}, (table) => ({
  emailRecipientHistoryIdx: index('inquiries_email_recipient_history_idx')
    .on(sql`lower(btrim(${table.email}))`, table.createdAt.desc(), table.id.desc())
    .where(sql`${table.recipientUserId} is not null`),
  recipientUserIdx: index('inquiries_recipient_user_idx').on(table.recipientUserId),
}));

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value'),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const aboutPage = pgTable('about_page', {
  id: serial('id').primaryKey(),
  locale: text('locale').notNull().unique(),
  content: text('content'),
  factorySize: text('factory_size'),
  employeeCount: text('employee_count'),
  annualCapacity: text('annual_capacity'),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const aboutGallery = pgTable('about_gallery', {
  id: serial('id').primaryKey(),
  imageUrl: text('image_url').notNull(),
  imageType: text('image_type').notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  caption: text('caption'),
});

export const faqs = pgTable('faqs', {
  id: serial('id').primaryKey(),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { mode: 'string' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).notNull().defaultNow(),
});

export const faqTranslations = pgTable('faq_translations', {
  id: serial('id').primaryKey(),
  faqId: integer('faq_id').notNull().references(() => faqs.id, { onDelete: 'cascade' }),
  locale: text('locale').notNull(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
});

export const pageSeo = pgTable('page_seo', {
  id: serial('id').primaryKey(),
  pageSlug: text('page_slug').notNull(),
  locale: text('locale').notNull(),
  metaTitle: text('meta_title'),
  metaDescription: text('meta_description'),
});
