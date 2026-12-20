-- 공지사항 상단 고정 및 게시 종료일(만료일) 컬럼 추가
ALTER TABLE posts ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN expires_at TEXT;

CREATE INDEX IF NOT EXISTS idx_posts_type_pinned_created
  ON posts (type, is_pinned DESC, created_at DESC);
