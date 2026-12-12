-- 云端需求书按调用方计量（定价合同 monetization/1.3）：匿名 1 份/天、登录免费版
-- 30 份/月、专业版 100 份/月、工作室版 330 份/月、次卡 50 份（不过期）。月额度
-- 仍由 cloud_proposals 行数统计；这里补三张表：匿名按访客键按天计数、全站每日
-- 免费池、以及次卡余额（支付接入后由 webhook 写入，先到者先扣月额度）。
CREATE TABLE IF NOT EXISTS anon_usage (
  client_key TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (client_key, day)
);

CREATE TABLE IF NOT EXISTS site_usage (
  day TEXT PRIMARY KEY,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pack_credits (
  user_sub TEXT NOT NULL PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
