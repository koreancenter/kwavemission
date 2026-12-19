-- ============================================================================
-- K-WAVE MISSION — Local Development D1 Seed Script (DEV ONLY — NEVER PROD)
-- Usage:
--   npx wrangler d1 execute kwavemission --local --file=scripts/seed-local-d1.sql
-- ============================================================================

-- Ensure tables exist (matches docs/schema.sql exactly)
CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'active',
  icon TEXT DEFAULT '🎓',
  display_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT DEFAULT 'news',
  title TEXT NOT NULL,
  content TEXT,
  thumbnail_url TEXT,
  status TEXT DEFAULT 'active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS official_letters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_no TEXT UNIQUE NOT NULL,
  receiver TEXT NOT NULL,
  sender TEXT DEFAULT '케이웨이브 미션 대표선교사',
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  attachment_url TEXT,
  attachment_name TEXT,
  secret_token TEXT UNIQUE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  revision INTEGER DEFAULT 1,
  issue_date TEXT,
  show_seal INTEGER DEFAULT 1
);

-- Recommended production composite index for fast paginated archive queries
CREATE INDEX IF NOT EXISTS idx_posts_type_created_at ON posts (type, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts (created_at DESC, id DESC);

-- ----------------------------------------------------------------------------
-- Sample Editorial Journal Posts (16 posts: 6 news, 6 report, 4 notice)
-- Covers both Legacy HTML (with tables/images) and Markdown bodies for Phase 5 QA
-- ----------------------------------------------------------------------------
INSERT OR REPLACE INTO posts (id, type, title, content, thumbnail_url, status, created_at) VALUES
(
  101,
  'news',
  '자바 중부 협력 대학 한국학 심포지엄 및 청년 멘토링 현장 기록',
  '<h2>캠퍼스에서 시작된 학술과 복음의 대화</h2>
<p>지난달 인도네시아 자바 중부 거점 대학에서 한국과 인도네시아 교수진, 현지 대학생 140여 명이 함께한 한국학 학술 심포지엄이 열렸습니다. 대한민국의 산업화 경험과 공동체 윤리를 주제로 한 특강 이후, 소그룹 질의응답과 진로 멘토링이 늦은 오후까지 이어졌습니다.</p>
<blockquote>“한국어와 한국 문화를 배우며 시작된 만남이 삶의 방향과 소명을 묻는 깊은 대화로 이어지고 있습니다.”</blockquote>
<h3>주요 현장 열매</h3>
<ul>
  <li>협력 대학 한국어학과 재학생 대상 1:1 진로 및 학업 멘토링 진행</li>
  <li>현지 기독 학생 동아리 리더 18명과 하반기 성경 연구 모임 연계</li>
  <li>한국 동역교회의 후원으로 캠퍼스 작은 도서관 한국어 교재 120권 기증</li>
</ul>
<p>앞으로도 케이웨이브 미션은 현지 대학의 자율성과 학문적 필요를 존중하며, 다음 세대 리더들이 인격적으로 복음을 만나는 통로를 넓혀가겠습니다.</p>',
  NULL,
  'active',
  '2026-12-12 09:30:00'
),
(
  102,
  'news',
  '발리 및 동부 자바 대학 연합 K-Culture 학술 교류 워크샵 보고',
  '## 발리 거점 캠퍼스에서 열린 첫 공동 세미나

이번 가을 **발리**와 동부 자바 권역 5개 협력 대학의 한국어 교원 및 청년 리더들이 한자리에 모여 문화 교류 워크샵을 진행했습니다. 본 문서에서는 마크다운 기반 아티클 렌더링과 표 호환성을 함께 검증합니다.

> 배움의 자리에서 맺어진 신뢰가 지역 사회 전체를 섬기는 선교적 연대로 자라납니다.

### 권역별 참여 현황

| 권역 | 협력 대학 수 | 참여 학생 | 주요 프로그램 |
| --- | --- | --- | --- |
| 서부 자바 (반둥) | 14개교 | 310명 | 한국어 정규 강좌 및 멘토링 |
| 중부 자바 (족자카르타) | 11개교 | 240명 | 학술 심포지엄 및 도서 기증 |
| 동부 자바 · 발리 | 8개교 | 185명 | K-Culture 워크샵 및 청년 교제 |

### 향후 계획
- 2027년 상반기 발리 권역 신규 [한국어 교육 봉사단](/programs/) 파견
- 현지 교수진 대상 온라인 한국학 공동 세미나 월 1회 정례화 및 [동역 안내](/partner/) 연계',
  NULL,
  'active',
  '2026-12-08 14:15:00'
),
(
  103,
  'news',
  '반둥 빠순단 지역 대학생 한국어 말하기 대회와 복음의 접점',
  '<div class="legacy-wrapper" style="color: red;"><p>서부 자바 <strong>반둥(Bandung)</strong> 지역의 협력 캠퍼스에서 제6회 한국어 말하기 대회가 성황리에 개최되었습니다.&nbsp;예선을 통과한 24명의 대학생이 ‘나의 꿈과 공동체’를 주제로 발표하며 깊은 울림을 전했습니다.</p>
<figure><img src="/assets/images/editorial/landscape-02.webp" alt="서부 자바 반둥 지역 풍경" style="border: 3px solid blue;"><figcaption>서부 자바 문화 교류 현장 기록 (Photo by Florian Giorgio · Unsplash)</figcaption></figure>
<h3>현장 일정 요약 (레거시 HTML 테이블)</h3>
<table border="1" style="width:100%">
  <thead>
    <tr><th>구분</th><th>일시</th><th>장소</th><th>참여 인원</th><th>비고</th></tr>
  </thead>
  <tbody>
    <tr><td>오전 예선</td><td>09:30 ~ 12:00</td><td>반둥 협력 대학 대강당</td><td>85명</td><td>한국어 초·중급 부문</td></tr>
    <tr><td>오후 본선</td><td>13:30 ~ 16:30</td><td>캠퍼스 문화센터</td><td>160명</td><td>시상 및 한국 문화 교류</td></tr>
  </tbody>
</table>
<p>대회를 마친 뒤 참가자들과 한국 동역교회 청년 봉사단이 함께 저녁 식사를 나누며 지속적인 교제를 약속했습니다. 사역 참여 및 협력 안내는 <a href="/ministry/">다섯 가지 핵심 사역</a> 페이지와 <a href="https://cafe.naver.com/kiimorg">K-Wave Mission 오픈 커뮤니티</a>에서 확인하실 수 있습니다.</p></div>',
  NULL,
  'active',
  '2026-11-29 11:20:00'
),
(
  104,
  'news',
  '수마트라 북부 대학 한국학 자료실 개관 및 교수진 간담회',
  '## 수마트라 북부에 마련된 작은 배움의 창

수마트라 북부 협력 대학 캠퍼스 내에 한국어·한국학 전문 자료실이 새롭게 문을 열었습니다. 한국 내 동역 교수 233명 네트워크가 기증한 전공 서적과 시청각 자료 450여 점이 비치되었습니다.

### 현장 나눔
- 현지 한국어학과 학과장 및 교수진 12명과 2027년 공동 연구 주제 협의
- 교환학생 장학 추천 제도 및 **은혜로운 한국생활** 연계 설명회 진행
- 방학 기간 온라인 한국어 회화 튜터링 40명 신규 배정',
  NULL,
  'active',
  '2026-11-18 16:00:00'
),
(
  105,
  'news',
  '2026 하반기 은혜로운 한국생활 교환학생 수료식 및 감사 예배',
  '<h2>한국에서 경험한 환대와 복음의 공동체</h2>
<p>2026년 하반기 동안 한국에 머물며 학업과 공동체 생활을 이어온 인도네시아 교환학생 16명이 수료 감사 예배를 드렸습니다. 호스트 패밀리로 섬겨 주신 동역교회 가정들이 함께 모여 귀국 이후의 여정을 축복했습니다.</p>
<ul>
  <li>10주간 한국어 심화 세미나 및 기독교 세계관 독서 모임 완주</li>
  <li>호스트 패밀리 8가정과의 주말 가정 초청 및 명절 교제</li>
  <li>귀국 후 현지 캠퍼스 거점센터 차세대 코디네이터로 동역 예정</li>
</ul>',
  NULL,
  'active',
  '2026-11-04 10:45:00'
),
(
  106,
  'news',
  '술라웨시 남부 마카사르 협력 캠퍼스 첫 방문 및 교육 협약 체결',
  '## 동부 인도네시아로 확장되는 고등교육선교

술라웨시 남부 마카사르의 주요 대학을 방문하여 한국어 비교과 과정 개설을 위한 상호 협력 의향서를 체결했습니다. 자바와 수마트라를 넘어 동부 열도까지 교육 플랫폼이 자연스럽게 연결되고 있습니다.

- 마카사르 지역 대학생 90여 명 대상 K-Culture 특강 진행
- 현지 교회 청년부 리더들과 연합 기도회 및 사역 방향 공유',
  NULL,
  'active',
  '2026-10-21 09:15:00'
),
(
  201,
  'report',
  '2026년 12월 둘째 주 인도네시아 거점센터 주간 선교 브리핑',
  '<h2>금주 현장 핵심 요약</h2>
<ul>
  <li>자바 거점센터 연말 학기 종강 및 수료 학생 62명 대상 소그룹 교제 완료</li>
  <li>동역교회 청년 단기선교팀 2027년 1월 파견 일정 및 안전 프로토콜 최종 점검</li>
  <li>현지 교회 성탄 성경캠프 교재 인쇄 및 장학생 12명 하반기 장학금 전달</li>
</ul>
<h3>함께 기도해 주세요</h3>
<p>방학을 맞은 현지 대학생들이 고향으로 돌아가서도 믿음의 교제를 이어가며, 새 학기 거점센터 사역을 섬길 현지 리더들이 든든히 세워지도록 기도 부탁드립니다.</p>',
  NULL,
  'active',
  '2026-12-11 08:00:00'
),
(
  202,
  'report',
  '2026년 12월 첫째 주 동역교회 1캠퍼스 협력 및 장학 사역 리포트',
  '<h2>동역교회 협력 브리핑</h2>
<ul>
  <li>1교회 1캠퍼스 협력 교회 대상 4분기 현장 사역 보고 및 온라인 기도회 진행</li>
  <li>한국 유학생 호스트 패밀리 가정 6곳 신규 매칭 및 오리엔테이션 완료</li>
  <li>인도네시아 현지 작은 교회 공부방 겨울방학 특강 커리큘럼 확정</li>
</ul>
<h3>다음 주 주요 일정</h3>
<p>국내 동역 교수진 간담회와 2027년 상반기 학술 교류 프로젝트 기획 회의가 예정되어 있습니다.</p>',
  NULL,
  'active',
  '2026-12-04 08:00:00'
),
(
  203,
  'report',
  '2026년 11월 넷째 주 반둥·족자카르타 한국어 강사 파견 현황 브리핑',
  '## 11월 4주차 현장 브리핑

- 반둥 및 족자카르타 거점 한국어 강좌 기말 평가 완료 (수강생 215명)
- 발리 협력 대학 2027년 봄학기 초청 강사 비자 서류 접수 완료
- 현지 스태프 월례 수련회 및 2027년 사역 예산안 1차 검토

### 기도 제목
파견을 준비 중인 신규 한국어 교육 봉사자들이 언어와 문화 적응을 잘 마치고 현지에 안정적으로 정착하도록 기도해 주세요.',
  NULL,
  'active',
  '2026-11-27 08:00:00'
),
(
  204,
  'report',
  '2026년 11월 셋째 주 장학생 멘토링 및 현지 교회 연합 사역 보고',
  '## 11월 3주차 사역 요약

- 차세대 기독 리더 장학생 18명 1:1 학업·신앙 정기 면담 진행
- 중부 자바 현지 교회 청소년부 대상 K-Food 교제 및 찬양 집회 지원
- 온라인 한국어 화상 수업 3기 중간 설문 및 교재 개정안 반영',
  NULL,
  'active',
  '2026-11-20 08:00:00'
),
(
  205,
  'report',
  '2026년 11월 둘째 주 국내 교수 네트워크 세미나 및 동역 보고',
  '<h2>11월 2주차 국내외 연계 브리핑</h2>
<ul>
  <li>크리스천 교수 네트워크 233인 분과별 온라인 간담회 개최</li>
  <li>인도네시아 유학생 대상 진로 탐색 및 대학원 진학 상담 9건 진행</li>
  <li>수마트라 북부 협력 대학 도서 발송 물류 통관 완료</li>
</ul>',
  NULL,
  'active',
  '2026-11-13 08:00:00'
),
(
  206,
  'report',
  '2026년 11월 첫째 주 가을학기 중간 점검 및 단기 파견 준비 보고',
  '## 11월 1주차 주간 리포트

- 49개 협력 대학 가을학기 중간 출석률 및 학습 만족도 점검
- 겨울방학 ‘인도네시아 10일 살기’ 협력 교회 오리엔테이션 자료 배포
- 현지 거점센터 시설 안전 점검 및 비상 연락망 업데이트 완료',
  NULL,
  'active',
  '2026-11-06 08:00:00'
),
(
  301,
  'notice',
  '[RECRUITMENT] 2027년 상반기 인도네시아 10일 살기 단원 모집 안내',
  '<h2>2027년 상반기 문화·교육 교류 단원 모집</h2>
<p>한국교회 성도와 청년들이 인도네시아 현지 대학 및 거점센터를 방문하여 한국 문화와 복음의 사랑을 나누는 <strong>인도네시아 10일 살기</strong> 단원을 모집합니다.</p>
<ul>
  <li><strong>모집 기간:</strong> 2026년 12월 15일 ~ 2027년 1월 15일</li>
  <li><strong>파견 일정:</strong> 2027년 2월 중 (9박 10일)</li>
  <li><strong>참여 대상:</strong> 고등교육선교와 K-Culture 사역에 헌신하고자 하는 성도 및 청년</li>
  <li><strong>문의:</strong> admin@kwavemission.org / 070-7781-2585</li>
</ul>',
  NULL,
  'active',
  '2026-12-10 10:00:00'
),
(
  302,
  'notice',
  '2027 K-Alliance Networking Day 정기 동역자 모임 일정 공지',
  '<h2>2027 K-Alliance Networking Day 안내</h2>
<p>한 해 동안 기도와 재정, 전문성으로 함께해 주신 K-Alliance 동역교회 및 개인 멤버십 회원분들을 초청하여 2027년 사역 비전을 나누는 네트워킹 데이를 개최합니다.</p>
<ul>
  <li><strong>일시:</strong> 2027년 2월 20일 (토) 오전 10:30</li>
  <li><strong>대상:</strong> K-Alliance 정기 동역자 및 협력 교회·기관 담당자</li>
  <li><strong>내용:</strong> 2026 사역 결산 보고, 2027 인도네시아 캠퍼스 사역 계획 발표, 동역자 교제</li>
</ul>',
  NULL,
  'active',
  '2026-12-01 11:00:00'
),
(
  303,
  'notice',
  '[PROGRAM ANNOUNCEMENT] 2027 봄학기 온라인 한국어 교실 봉사단 지원 안내',
  '## 2027 봄학기 한국어 교실 봉사단 모집

인도네시아 협력 대학 재학생을 대상으로 주 1~2회 온라인 한국어 수업을 섬겨 주실 봉사자를 모집합니다.

- **지원 마감:** 2027년 1월 25일
- **활동 기간:** 2027년 3월 ~ 6월 (14주)
- **제공 지원:** K-Wave Mission 한국어 표준 교안 및 현지 통역 코디네이터 매칭',
  NULL,
  'active',
  '2026-11-22 10:30:00'
),
(
  304,
  'notice',
  '[공지] 2026년 연말 재정 동역 기부금 영수증 발급 및 정산 안내',
  '<h2>2026년 연말 동역 결산 및 안내</h2>
<p>올 한 해 케이웨이브 미션의 인도네시아 고등교육선교 사역에 기도와 재정으로 동역해 주신 모든 교회와 성도님께 진심으로 감사드립니다.</p>
<p>관련 문의 및 확인서 발급 요청은 공식 이메일(admin@kwavemission.org) 또는 사무국(070-7781-2585)으로 연락해 주시면 신속히 안내해 드리겠습니다.</p>',
  NULL,
  'active',
  '2026-11-10 09:00:00'
);

-- ----------------------------------------------------------------------------
-- Sample Mission Programs (2 recruiting, 1 ongoing)
-- ----------------------------------------------------------------------------
INSERT OR REPLACE INTO programs (slug, category, title, description, status, icon, display_order) VALUES
(
  'indonesia-10-days',
  '문화 교류',
  '인도네시아 10일 살기',
  '## 현지 대학과 교회를 잇는 10일간의 현장 동행
인도네시아 현지 협력 대학 및 거점센터와 연계하여 진행되는 단기 교육·문화 교류 프로그램입니다.

### 주요 활동
- **Korean Day & K-Food 문화 교류:** 현지 대학생들과 함께하는 인격적 만남
- **캠퍼스 특강 및 소그룹 멘토링:** 한국 청년·전문가의 경험 나눔
- **현지 교회 연합 예배 및 성경캠프 지원**

### 참여 문의
개인 또는 교회 단위 참여가 가능하며, 동역 문의 페이지를 통해 일정과 준비 과정을 안내받으실 수 있습니다.',
  'recruiting',
  '🌏',
  1
),
(
  'korean-class-volunteers',
  '교육 선교',
  '[RECRUITMENT] 현지 대학 한국어 교실 봉사단',
  '## 한국어로 복음의 문을 여는 교육 동역
인도네시아 협력 대학 재학생과 현지 청년을 대상으로 온라인 및 오프라인 한국어 기초·회화 수업을 섬기는 봉사단 과정입니다.

### 참여 안내
- **활동 방식:** 주 1~2회 온라인 화상 수업 또는 방학 중 단기 현지 파견
- **지원 사항:** K-Wave Mission 맞춤형 한국어 교재 및 현지 코디네이터 매칭
- **대상:** 한국어 교육에 열정이 있는 크리스천 청년, 교사, 은퇴 전문가',
  'recruiting',
  '🎓',
  2
),
(
  'one-month-mission',
  '전문성 선교',
  '평생에 한 달 선교지에서 살기',
  '## 나의 직업과 전문성으로 살아보는 선교적 일상
교수, 의사, 디자이너, 엔지니어, 목회자 등 각 분야의 전문인들이 한 달간 인도네시아 거점센터에 머물며 자신이 가진 지식과 경험으로 현지 대학과 교회를 섬기는 중기 파견 프로그램입니다.

### 프로그램 특징
- 현지 대학 수요에 맞춘 1:1 맞춤형 프로젝트 설계
- 숙소 및 현지 안전 인프라, 통역·코디네이션 전담 지원',
  'ongoing',
  '🧭',
  3
);

-- ----------------------------------------------------------------------------
-- Sample Official Letter (1 demo record for local /official.html?token=... QA)
-- ----------------------------------------------------------------------------
INSERT OR REPLACE INTO official_letters (id, doc_no, receiver, sender, title, content, secret_token, created_at) VALUES
(
  1,
  'KWM-2026-0801호',
  '동역교회 담임목사 및 선교담당 교역자 귀하',
  '케이웨이브 미션 대표선교사',
  '2027년 상반기 K-WAVE 고등교육선교 협력 및 단원 파견의 건',
  '<h3>1. 귀 교회의 부흥과 하나님의 은혜를 기원합니다.</h3>
<p>케이웨이브 미션(K-Wave Mission)은 한국학 기반 고등교육과 문화 교류를 통해 인도네시아 차세대 청년들에게 복음을 전하고 현지 리더를 세우는 고등교육선교 전문가 그룹입니다.</p>
<h3>2. 협력 제안 요약</h3>
<ul>
  <li><strong>선교 현장:</strong> 인도네시아 협력 대학 거점센터 및 지역 교회</li>
  <li><strong>주요 사역:</strong> 한국어 교육 봉사, K-Culture 학술·문화 교류, 차세대 리더 장학 멘토링</li>
  <li><strong>문의:</strong> 사무국 070-7781-2585 / admin@kwavemission.org</li>
</ul>',
  'kwm_demo_token_20260828',
  '2026-12-10 09:00:00'
);
