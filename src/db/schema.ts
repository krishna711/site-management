import {
  boolean,
  double,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

export interface VerificationRule {
  type:
    | "status_code_200"
    | "title_contains"
    | "title_equals"
    | "meta_desc_contains"
    | "meta_desc_equals"
    | "canonical_equals"
    | "schema_type_present"
    | "heading_contains"
    | "link_text_present"
    | "text_present"
    | "robots_allows_ai"
    | "llms_txt_present";
  expected?: string;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface BusinessProfile {
  businessName?: string;
  businessType?: string;
  telephone?: string;
  email?: string;
  streetAddress?: string;
  addressLocality?: string;
  addressRegion?: string;
  postalCode?: string;
  addressCountry?: string;
  priceRange?: string;
  openingHours?: string;
  logoUrl?: string;
  socialLinks?: string[];
}

export const projects = mysqlTable("projects", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 191 }).notNull(),
  domain: varchar("domain", { length: 255 }).notNull(),
  wpUrl: varchar("wp_url", { length: 512 }),
  wpUsername: varchar("wp_username", { length: 191 }),
  wpAppPassword: text("wp_app_password"),
  gscProperty: varchar("gsc_property", { length: 255 }),
  ga4PropertyId: varchar("ga4_property_id", { length: 100 }),
  seoPlugin: mysqlEnum("seo_plugin", ["seopress", "yoast", "rankmath", "other"])
    .default("seopress")
    .notNull(),
  hasWpRocket: boolean("has_wp_rocket").default(true).notNull(),
  businessProfileJson: json("business_profile_json").$type<BusinessProfile>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const pages = mysqlTable("pages", {
  id: serial("id").primaryKey(),
  projectId: int("project_id").notNull(),
  url: varchar("url", { length: 768 }).notNull(),
  wpPostId: int("wp_post_id"),
  postType: varchar("post_type", { length: 64 }).default("page"),
  importanceScore: double("importance_score").default(1).notNull(),
  lastCrawledAt: timestamp("last_crawled_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const crawlSnapshots = mysqlTable("crawl_snapshots", {
  id: serial("id").primaryKey(),
  pageId: int("page_id").notNull(),
  statusCode: int("status_code").notNull(),
  title: text("title"),
  metaDesc: text("meta_desc"),
  canonical: varchar("canonical", { length: 768 }),
  robotsMeta: varchar("robots_meta", { length: 255 }),
  h1: text("h1"),
  headingsJson: json("headings_json").$type<{ tag: string; text: string }[]>(),
  schemaTypesJson: json("schema_types_json").$type<string[]>(),
  schemaRawJson: json("schema_raw_json").$type<unknown[]>(),
  wordCount: int("word_count").default(0).notNull(),
  internalLinksCount: int("internal_links_count").default(0).notNull(),
  externalLinksCount: int("external_links_count").default(0).notNull(),
  missingAltCount: int("missing_alt_count").default(0).notNull(),
  hasLlmsTxt: boolean("has_llms_txt").default(false).notNull(),
  aiBotsBlockedJson: json("ai_bots_blocked_json").$type<string[]>(),
  markdownContent: text("markdown_content"),
  lcpMs: double("lcp_ms"),
  cls: double("cls"),
  inpMs: double("inp_ms"),
  performanceScore: int("performance_score"),
  crawledAt: timestamp("crawled_at").defaultNow().notNull(),
});

export const gscPageMetrics = mysqlTable("gsc_page_metrics", {
  id: serial("id").primaryKey(),
  pageId: int("page_id").notNull(),
  dateRangeDays: int("date_range_days").default(28).notNull(),
  clicks: int("clicks").default(0).notNull(),
  impressions: int("impressions").default(0).notNull(),
  ctr: double("ctr").default(0).notNull(),
  avgPosition: double("avg_position").default(0).notNull(),
  topQueriesJson: json("top_queries_json").$type<GscQueryRow[]>(),
  syncedAt: timestamp("synced_at").defaultNow().notNull(),
});

export const tasks = mysqlTable("tasks", {
  id: serial("id").primaryKey(),
  projectId: int("project_id").notNull(),
  pageId: int("page_id").notNull(),
  pillar: mysqlEnum("pillar", ["SEO", "AEO", "GEO"]).notNull(),
  priority: mysqlEnum("priority", ["high", "medium", "low"]).notNull(),
  status: mysqlEnum("status", [
    "open",
    "in_progress",
    "implemented",
    "verified",
    "failed",
    "dismissed",
  ])
    .default("open")
    .notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  issueDetail: text("issue_detail").notNull(),
  currentValue: text("current_value"),
  suggestedValue: text("suggested_value").notNull(),
  verificationRuleJson: json("verification_rule_json")
    .$type<VerificationRule>()
    .notNull(),
  statusComment: text("status_comment"),
  updatedBy: varchar("updated_by", { length: 100 }),
  impactScore: double("impact_score").default(50).notNull(),
  verifiedAt: timestamp("verified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const verificationLogs = mysqlTable("verification_logs", {
  id: serial("id").primaryKey(),
  taskId: int("task_id").notNull(),
  passed: boolean("passed").notNull(),
  observedValue: text("observed_value"),
  notes: text("notes"),
  checkedAt: timestamp("checked_at").defaultNow().notNull(),
});

export const notes = mysqlTable("notes", {
  id: serial("id").primaryKey(),
  content: text("content").notNull(),
  noteDate: varchar("note_date", { length: 10 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const trackedKeywords = mysqlTable("tracked_keywords", {
  id: serial("id").primaryKey(),
  projectId: int("project_id").notNull(),
  keyword: varchar("keyword", { length: 255 }).notNull(),
  locationCode: int("location_code").default(2840).notNull(),
  languageCode: varchar("language_code", { length: 16 }).default("en").notNull(),
  lastRank: int("last_rank"),
  previousRank: int("previous_rank"),
  matchedUrl: varchar("matched_url", { length: 768 }),
  aiOverviewPresent: boolean("ai_overview_present").default(false).notNull(),
  aiOverviewCited: boolean("ai_overview_cited").default(false).notNull(),
  lastCheckedAt: timestamp("last_checked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rankHistory = mysqlTable("rank_history", {
  id: serial("id").primaryKey(),
  keywordId: int("keyword_id").notNull(),
  rankPosition: int("rank_position"),
  matchedUrl: varchar("matched_url", { length: 768 }),
  aiOverviewPresent: boolean("ai_overview_present").default(false).notNull(),
  aiOverviewCited: boolean("ai_overview_cited").default(false).notNull(),
  checkedAt: timestamp("checked_at").defaultNow().notNull(),
});

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 100 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: mysqlEnum("role", ["admin", "member"]).default("member").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const recurringTasks = mysqlTable("recurring_tasks", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  scope: mysqlEnum("scope", ["all_sites", "single_site"])
    .default("all_sites")
    .notNull(),
  projectId: int("project_id"),
  frequency: mysqlEnum("frequency", [
    "daily",
    "weekly",
    "biweekly",
    "monthly",
    "once",
  ])
    .default("weekly")
    .notNull(),
  nextDueDate: varchar("next_due_date", { length: 10 }).notNull(),
  lastCompletedAt: timestamp("last_completed_at"),
  lastCompletedBy: varchar("last_completed_by", { length: 100 }),
  lastComment: text("last_comment"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const recurringTaskLogs = mysqlTable("recurring_task_logs", {
  id: serial("id").primaryKey(),
  recurringTaskId: int("recurring_task_id").notNull(),
  projectId: int("project_id"),
  title: varchar("title", { length: 255 }).notNull(),
  completedBy: varchar("completed_by", { length: 100 }).notNull(),
  comment: text("comment"),
  dueDate: varchar("due_date", { length: 10 }).notNull(),
  nextDueDate: varchar("next_due_date", { length: 10 }),
  completedAt: timestamp("completed_at").defaultNow().notNull(),
});
