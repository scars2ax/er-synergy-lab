# ER Synergy Lab — 이터널 리턴 주간 패치 · 성향별 아이템 티어 & 빌드 연구소

> **정석 메타를 넘어, 원하는 플레이 성향(예: 풀스증 에스텔, 공속스증 에스텔)에 최적화된 부위별 아이템 티어리스트·스킬 선마·주특/부특 조합을 공식 게임 이미지와 함께 즉각 도출하는 정적 웹앱(GitHub Pages) + 주간 자동 패치 동기화 프로젝트**

---

## 주요 기능

1. **매주 패치 자동 동기화 (`pipeline/` + GitHub Actions)**
   - 님블뉴런 공식 Open API(`open-api.bser.io` `/v2/data/*`, `/v1/l10n/Korean`)로 실험체·무기·방어구·특성 정형 스탯 수집
   - 공식 홈페이지 패치노트 JSON API(`playeternalreturn.com/api/v1/posts/news?categoryPath=patchnote`) 및 본문 파싱으로 버프/너프/조정 내역 자동 추출
   - 공식 게임 에셋 CDN(`CharLobby`, `CharProfile`, `CharCommunity`, `ItemIcon`, `SkillIcon`, `TraitSkillIcon`, `Ico_Ability`) 자동 검증
   - 패치별 스냅샷(`patch-13.2.json`, `patch-13.3.json`) 비교로 **티어 변동(▲/▼/NEW)** 자동 추적

2. **하이브리드 성향 기반 시너지 엔진 (`web/src/engine/`)**
   - **3축 스코어링**: 스탯 효율(`statScore`) + 실험체 실제 스킬 계수 기반 전투 시뮬레이션(`skillSimScore`) + 아이템 고유효과 태그 시너지(`passiveSynergyScore`)
   - **원클릭 성향 프리셋 + 세부 스탯 가중치 슬라이더**: `체력+스증 정석`, `풀스증 누킹`, `공속스증 지속딜`, `쿨감 유틸`, `치명타 평타`, `방관 암살` 등
   - **고유효과 중복 방지 5부위 최적 빌드 조합** + **최적 스킬 마스터 순서(1~18레벨)** + **추천 주특성/부특성 조합**을 클라이언트에서 지연 없이 즉시 계산

3. **공식 이미지 중심 게임 HUD UI (`web/src/`) + GitHub Pages 정적 배포**
   - `output: "export"` 정적 빌드로 백엔드 서버 비용 없이 GitHub Pages로 바로 배포 가능

---

## 디렉터리 구조

```text
er-synergy-lab/
├── SPEC.md                       # 공통 데이터 스키마 및 엔진 API 명세
├── .github/workflows/
│   ├── weekly-patch-sync.yml     # 매주 목요일(KST) 자동 패치 동기화 커밋
│   └── deploy-pages.yml          # GitHub Pages 정적 배포
├── pipeline/                     # Python 공식 API · 패치노트 크롤러 · 시드 빌더
└── web/                          # Next.js 15 정적 웹앱 + 하이브리드 시너지 엔진
```

---

## 로컬 실행 방법

### 1) Python 패치 데이터 파이프라인 실행
```bash
cd pipeline
pip install -r requirements.txt

# (선택) 공식 API 키가 있다면 .env 파일 생성 후 입력
# ER_API_KEY=your_key_from_developer_eternalreturn_io

# 하이브리드 동기화 (API 키 없으면 검증된 시드 + 실시간 패치노트 파싱으로 동작)
python sync_patch.py --mode hybrid --verify-assets

# 파이프라인 테스트
pytest tests/test_pipeline.py
```

### 2) Next.js 프론트엔드 & 엔진 테스트 실행
```bash
cd web
npm install

# 하이브리드 스코어링 엔진 유닛 테스트
npm test

# 개발 서버 실행 (http://localhost:3000)
npm run dev

# GitHub Pages용 정적 빌드 (web/out 생성)
npm run build
```

---

## GitHub Pages & 주간 자동 패치 배포 방법

1. 이 저장소를 GitHub에 Push합니다.
2. **Settings → Pages → Source**에서 **GitHub Actions**를 선택합니다.
3. (선택) **Settings → Secrets and variables → Actions**에 `ER_API_KEY`(님블뉴런 개발자 포털 발급 키)를 등록하면 매주 목요일 오전 9시(KST) `weekly-patch-sync.yml`이 자동으로 최신 패치 데이터를 갱신하고 `deploy-pages.yml`이 사이트를 재배포합니다.
