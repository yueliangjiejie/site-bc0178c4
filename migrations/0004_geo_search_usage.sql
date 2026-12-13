-- 0004: AI Search Visibility 采样计量（/api/geo-search）。
-- 独立于付费与文档额度（usage_counters）之外单独计数：按登录账户 + UTC 日，
-- 原子递增（UPDATE ... WHERE used < limit RETURNING），禁止匿名扣费。
CREATE TABLE IF NOT EXISTS geo_search_usage (
  user_sub TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_sub, day)
);
