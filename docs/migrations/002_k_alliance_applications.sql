-- K-Alliance 온라인 동역 멤버십 신청 테이블
CREATE TABLE IF NOT EXISTS k_alliance_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  organization TEXT,
  roles TEXT NOT NULL,                  -- JSON array: ["기도", "재정", "공동체", "전문성"]
  pledge_type TEXT,                     -- 'regular' (정기) | 'one-time' (비정기) | NULL
  pledge_units INTEGER,                 -- 1구좌 = 5만 원 (재정 선택 시)
  message TEXT,
  privacy_agreed INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'new',   -- 'new' (신규) | 'contacting' (연락중) | 'completed' (완료) | 'hold' (보류)
  admin_memo TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_k_alliance_status ON k_alliance_applications (status);
CREATE INDEX IF NOT EXISTS idx_k_alliance_created_at ON k_alliance_applications (created_at DESC);
