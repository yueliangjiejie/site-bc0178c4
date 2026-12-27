CREATE TABLE IF NOT EXISTS document_checks (
  document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
  input_id TEXT NOT NULL,
  output_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS delivery_packs (
  document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
  order_ref TEXT UNIQUE REFERENCES shipsite_orders(id)
);
CREATE TABLE IF NOT EXISTS moderation_terms (term TEXT PRIMARY KEY);
INSERT OR IGNORE INTO moderation_terms(term) VALUES
 ('色情'),('淫秽'),('裸照'),('儿童性剥削'),('未成年性'),('血腥'),('虐杀'),('仇恨言论'),('种族清洗'),('自杀教程'),('自残教程'),
 ('换脸'),('深度伪造'),('名人冒充'),('冒充总统'),('政治人物'),('仿冒商标'),('盗版'),('侵权复制'),('高仿品牌'),('假冒品牌'),
 ('pornography'),('explicit sex'),('csam'),('child abuse'),('graphic gore'),('hate speech'),('self-harm instructions'),
 ('deepfake'),('celebrity impersonation'),('political impersonation'),('counterfeit'),('pirated');
CREATE TABLE IF NOT EXISTS reviewer_access (
  email TEXT PRIMARY KEY, activate_by TEXT NOT NULL, subject TEXT UNIQUE, expires_at TEXT
);
