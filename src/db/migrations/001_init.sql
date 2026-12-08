-- MBNNEWS: initial schema
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','chief','editor','journalist')),
  active INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE media (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('image','video','audio','document','subtitle')),
  filename TEXT NOT NULL,
  original_name TEXT,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  width INTEGER, height INTEGER,
  variants TEXT,
  title TEXT, description TEXT, alt TEXT, source TEXT, rights_holder TEXT,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_media_kind ON media(kind, created_at);

CREATE TABLE authors (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT,
  bio TEXT,
  email TEXT,
  photo_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE sections (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  parent_id INTEGER REFERENCES sections(id) ON DELETE CASCADE,
  description TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  in_menu INTEGER NOT NULL DEFAULT 1,
  on_home INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE regions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cities (
  id INTEGER PRIMARY KEY,
  region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE articles (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  lead TEXT,
  body TEXT,
  type TEXT NOT NULL DEFAULT 'news',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','changes_requested','approved','scheduled','published','archived')),
  section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
  author_id INTEGER REFERENCES authors(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  image_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  image_caption TEXT,
  media_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  embed_url TEXT,
  subtitle_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  transcript TEXT,
  sources TEXT,
  verdict TEXT,
  seo_title TEXT,
  seo_description TEXT,
  review_notes TEXT,
  correction_note TEXT,
  corrected_at TEXT,
  scheduled_at TEXT,
  published_at TEXT,
  content_updated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  is_demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_articles_pub ON articles(status, published_at DESC);
CREATE INDEX idx_articles_section ON articles(section_id, status, published_at DESC);
CREATE INDEX idx_articles_author ON articles(author_id, status, published_at DESC);
CREATE INDEX idx_articles_type ON articles(type, status, published_at DESC);
CREATE INDEX idx_articles_sched ON articles(status, scheduled_at);

CREATE TABLE article_sections (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE, PRIMARY KEY (article_id, section_id));
CREATE TABLE article_tags (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE, PRIMARY KEY (article_id, tag_id));
CREATE TABLE article_regions (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, region_id INTEGER NOT NULL REFERENCES regions(id) ON DELETE CASCADE, PRIMARY KEY (article_id, region_id));
CREATE TABLE article_cities (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, city_id INTEGER NOT NULL REFERENCES cities(id) ON DELETE CASCADE, PRIMARY KEY (article_id, city_id));
CREATE TABLE article_gallery (article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, media_id INTEGER NOT NULL REFERENCES media(id) ON DELETE CASCADE, position INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (article_id, media_id));
CREATE INDEX idx_as_section ON article_sections(section_id);
CREATE INDEX idx_at_tag ON article_tags(tag_id);
CREATE INDEX idx_ar_region ON article_regions(region_id);
CREATE INDEX idx_ac_city ON article_cities(city_id);

CREATE TABLE revisions (
  id INTEGER PRIMARY KEY,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  status TEXT,
  note TEXT,
  snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_revisions_article ON revisions(article_id, id DESC);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_entity ON audit_log(entity, entity_id);

CREATE TABLE dossiers (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  image_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  published INTEGER NOT NULL DEFAULT 1,
  on_home INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE dossier_events (
  id INTEGER PRIMARY KEY,
  dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  article_id INTEGER REFERENCES articles(id) ON DELETE SET NULL,
  url TEXT,
  document_id INTEGER REFERENCES media(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE dossier_articles (dossier_id INTEGER NOT NULL REFERENCES dossiers(id) ON DELETE CASCADE, article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE, PRIMARY KEY (dossier_id, article_id));

CREATE TABLE pages (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT,
  in_footer INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE menu_items (
  id INTEGER PRIMARY KEY,
  menu TEXT NOT NULL CHECK (menu IN ('header','footer')),
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE home_blocks (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('hero','latest','minute','explain','regions','dossiers','section','type','media')),
  title TEXT NOT NULL,
  section_id INTEGER REFERENCES sections(id) ON DELETE CASCADE,
  content_type TEXT,
  item_limit INTEGER NOT NULL DEFAULT 6,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE home_block_items (
  block_id INTEGER NOT NULL REFERENCES home_blocks(id) ON DELETE CASCADE,
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (block_id, article_id)
);

CREATE TABLE breaking_news (
  id INTEGER PRIMARY KEY,
  text TEXT NOT NULL,
  url TEXT,
  starts_at TEXT,
  ends_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE submissions (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('contact','tip','correction','reply','ads')),
  name TEXT, email TEXT, phone TEXT, subject TEXT,
  message TEXT NOT NULL,
  article_url TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','resolved','closed')),
  assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
  internal_notes TEXT,
  ip TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_submissions_status ON submissions(status, created_at DESC);

CREATE TABLE subscribers (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','unsubscribed')),
  token TEXT NOT NULL UNIQUE,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  unsubscribed_at TEXT
);

CREATE TABLE redirects (
  id INTEGER PRIMARY KEY,
  from_path TEXT NOT NULL UNIQUE,
  to_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Full-text search (normalized Arabic text maintained by the application)
CREATE VIRTUAL TABLE articles_fts USING fts5(title, lead, body, tags, tokenize = 'unicode61 remove_diacritics 2');
