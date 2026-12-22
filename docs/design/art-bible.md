# 아트 바이블 — 초안 v0.11 `[화풍 방향 · 외형 묶음: 결정 #478 · #479 · 세부: 제안]`

> **화풍 방향은 정해졌다 — [결정 #31](../DECISIONS.md)(귀여운 도트 그래픽)을 이 화풍으로 바꾼다. 해 보고 맞지 않으면 도트로 되돌릴 수 있게 둔다**(오너 2026-12-07 — 「#31을 이 화풍으로 바꾼다. 만약 해보고 별로면 도트로 돌릴수있게」, 임시 ID `결정 #478` — 정식 번호는 머지 때 공정관리 세션이 발급). 되돌릴 수 있게 지킬 것은 §13.
>
> **이 문서의 세부(팔레트 · 규격 · 프롬프트 · 수치)는 여전히 제안이고 초안이다. 그대로 쓰지 않는다**(오너 2026-12-07 — 「개선점이 있기에 그대로 사용하지는 않는다」).

| 항목 | 내용 |
|---|---|
| 상태 | `[결정 #478]` 화풍 방향(#31 대체 · 도트로 되돌릴 수 있게 · 판단 지점은 5단계 초입 「한 화면 시험」) · `[결정 #479]` 외형 묶음(국가별 기본 · 판 시작 때 바꿀 수 있다 · 두 묶음 먼저) — 임시 ID, 정식 번호는 머지 때 공정관리 세션이 발급. `[제안 P-REV-6]`([review-2026-12-02.md](review-2026-12-02.md))의 ③ 「아트 바이블 한 장」을 구체화한 것이다 |
| 근거 | [결정 #442](../DECISIONS.md)(아트는 AI 생성 · ChatGPT · 첫 시장 한국), 2026-12-07 시험 9장(1차: 증류동 장면 · 직원 부품 · 동아시아계 머리 / 2차: 빈 방 · 증류기 · 부품 9개 · 숙성고 · 통 · 여성 머리 / 3차: 두 층 높이 증류실 · 굽은 라인 암과 보일 볼 본체 · 높은 숙성고 / 4차: 숏 본체 · 램프를 높인 증류실 · 여성 한 벌 — 모두 15장) |
| 시점 | 아트는 5단계(Godot 이식 · 아트)의 일이다([결정 #458]). 지금 하는 것은 **그림과 규격의 시험**이고, 게임 코드는 건드리지 않는다 |
| 오너 의견(이 세션, 2026-12-02 ~ 12-07) | 첫인상은 **고급스러움** · 직원과 방문객이 **걸어 다닌다** · 손보는 방법은 AI 수정 · **숙성고는 증류동과 다른 건물** · **직원 외형을 국가별로 고른다**(국가마다 기본 묶음, 판 시작 때 바꿀 수 있다) — 기본 외형은 영미권(영국 · 미국 등) · 동아시아계(한국 · 일본 등) 두 종류만 먼저 만든다 · 시험판은 저장소에 보관하지 않는다 |
| 시험판 | 시험 그림 15장으로 걷기 · 조명 · 낮밤 · 외형 바꾸기 · **증류기 36조합 조립 · 통 격자 쌓기**를 코드로만 만든 한 장짜리 HTML이 있다. **저장소에는 보관하지 않는다**(오너 2026-12-07 — 오너에게 파일로 전달) |
| 쓰는 법 | 그림을 뽑기 전에 §2 · §3 · §8을 보고, 뽑은 뒤에 §9로 합격 여부를 본다 |
| v0.11(VIS 세션 2026-12-19 · [결정 #551]) | 빈칸 넷에 제안을 달았다 — 건물 사이 이동 `[제안 P-VIS-2]`(§4.1) · 기준 해상도와 확대 `[제안 P-VIS-3]`(§5.1 — 뒤에 [결정 #552]로 정해짐) · 화면 색 `[제안 P-VIS-4]`(§3.1) · 캐릭터와 게임 수치 `[제안 P-VIS-5]`(§6.5). **모두 제안이다 — 오너가 PM 세션에서 정하기 전에는 결정이 아니다.** 함께 볼 것: 그림 목록표 [vis-asset-list.md](vis-asset-list.md) · 조사 [vis-research.md](vis-research.md). 2026-12-22에 오너가 보여 준 그림 9장 · 시험판 2개로 제안을 대조했다(고친 곳: §3.1 「좋음」 색 · §4.1 조건 2 · §10.4 머리 수) |

**아직 고쳐야 할 것(이 초안의 개선점)**
- **화풍 확정 시험은 끝났다**(§10.2 ~ §10.4 — 화풍 때문에 버린 그림 없음). 화풍 방향은 오너가 정했다(결정 #478). 남은 것은 수가 늘 때 그림체가 사실적으로 흐르는 위험과, 실제 게임 화면에서 한 번 더 보는 일이다(§13.3의 판단 지점 — 5단계 초입)
- 팔레트는 시험 장면 한 장에서 뽑은 근사값이다. 장면이 늘면 다시 맞춘다
- ~~해상도 · 확대 방법이 정해지지 않았다(§5)~~ → 시험용 기준을 정했다([결정 #552], §5.1). 확대 품질은 그림으로 봐야 한다
- 화면(UI) 색 3개는 근거 없는 제안값이다(§3) → `[제안 P-VIS-4]`(§3.1)

---

## 1. 한 줄 방향

**「램프 불빛 아래의 구리와 참나무」 — 따뜻한 유화 질감으로 그린 작은 증류소를 옆에서 잘라 본다.**

- 목표하는 첫인상은 **고급스러움**이다. 차갑거나 어두운 고급이 아니라 **따뜻한** 고급이다
- 장면은 유화 질감(페인터리), 라벨 · 상자 · 화면 테두리는 판화 · 빈티지 라벨풍으로 그린다
- 그림은 **정지 그림**이고, 움직임은 전부 코드가 만든다(§7)

## 2. 화풍 규칙

| 항목 | 규칙 | 이유 |
|---|---|---|
| 시점 | **정면에서 본 옆모습 단면도.** 원근 없음. 바닥만 얕게 보인다 | 부품을 겹쳐 그릴 수 있고, 캐릭터가 좌우로만 걸으면 된다 |
| 조명 | 실내는 **따뜻한 램프 빛**, 실외는 늦은 오후 햇빛. 빛은 왼쪽 위에서 온다 | 장면끼리 빛의 방향이 다르면 한 게임처럼 보이지 않는다 |
| 질감 | 붓 자국이 보이는 유화. 외곽선은 긋지 않는다 | 시험 장면의 질감을 기준으로 삼는다 |
| 밝기 | 화면의 가장 어두운 색은 짙은 갈색이다. **순검정은 쓰지 않는다** | 묵직하고 어두워지는 것을 막는다(고급스러움과 아늑함의 균형) |
| 채도 | 구리 · 호박색만 채도가 높다. 나머지는 낮춘다 | 눈이 증류기와 술로 간다 |
| 금지 | 글자 · 로고 · 숫자를 그림 안에 넣지 않는다. 실존 브랜드 · 실존 증류소를 닮게 하지 않는다 | AI가 그린 글자는 깨지고, 닮은 그림은 권리 문제가 된다 |

## 3. 팔레트

시험 장면에서 뽑은 근사값이다. 새 그림은 이 색 범위 안에 들어와야 한다. 화면(UI) 색 3개는 장면에서 뽑은 것이 아니라 제안값이다.

| 역할 | 이름 | 색상 코드 | 쓰는 곳 |
|---|---|---|---|
| 가장 어두운 색 | 짙은 밤나무 | `#39220F` | 그림자, 들보의 어두운 쪽 |
| 나무 어두움 | 참나무 그늘 | `#592D0E` | 들보, 통의 테 사이 |
| 나무 중간 | 참나무 | `#793C12` | 기둥, 통 |
| 나무 밝음 | 꿀빛 나무 | `#C78A49` | 빛 받은 나무, 바닥 돌 |
| 구리 어두움 | 구리 그늘 | `#A75317` | 증류기의 어두운 쪽 |
| 구리 | 구리 | `#CF7222` | 증류기 · 배관 |
| 빛 | 호박 | `#EE9E39` | 램프 빛, 술, 강조 |
| 회벽 | 크림 회벽 | `#F2C696` | 빛 받은 벽, 하늘의 구름 |
| 돌 | 모래 돌 | `#8C7655` | 석조 벽, 굴뚝 |
| 초록 | 슬레이트 올리브 | `#524D30` | 지붕, 타일 |
| 초록 어두움 | 앞치마 초록 | `#3E3920` | 작업복, 담쟁이 |
| 화면 종이 `[제안]` | 크림 종이 | `#F4E8D0` | 정보 패널 바탕 |
| 화면 잉크 `[제안]` | 잉크 갈색 | `#2B1A0E` | 본문 글자(크림 종이 위 대비 13.8:1) |
| 화면 강조 `[제안]` | 구리 그늘 | `#A75317` | 버튼 · 강조(크림 종이 위 대비 4.4:1 — 작은 글자에는 쓰지 않는다) |

- 파랑은 하늘과 밤 연출에만 쓴다. 밤은 그림을 새로 그리지 않고 코드로 푸른 색을 곱한다(§7)

### 3.1 화면 색 `[제안 P-VIS-4]`

**제안:** 화면 색 3개 가운데 종이 · 잉크는 그대로 두고, **강조색만 한 단계 어둡게** 바꾼다. 상태를 알리는 색 3개를 더한다.

| 역할 | 이름 | 색상 코드 | 크림 종이 위 대비 | 쓰는 곳 |
|---|---|---|---|---|
| 종이 | 크림 종이 | `#F4E8D0` | — | 정보 패널 바탕(그대로) |
| 잉크 | 잉크 갈색 | `#2B1A0E` | 13.8:1 | 본문 글자 · 숫자(그대로) |
| 강조 | 짙은 구리 | `#9A4A12`(지금 `#A75317`) | 5.2:1(지금 4.4:1) | 버튼 · 누를 수 있는 글자 |
| 나쁨 `[새로]` | 벽돌 빨강 | `#8E2A1E` | 6.9:1 | 적자 · 경고 · 감점 |
| 좋음 `[새로]` | 잎 초록 | `#456A22` | 5.2:1 | 흑자 · 달성 |
| 흐림 `[새로]` | 마른 참나무 | `#6E5B46` | 5.3:1 | 못 누르는 버튼 · 덜 중요한 글자 |

- **근거:** 지금 강조색은 대비 4.4:1이라 작은 글자에 못 쓴다(읽기 쉬운 글자의 흔한 기준은 4.5:1 이상 — 웹 접근성 지침 AA). 버튼 글자는 대개 작다. `#9A4A12`는 같은 구리 계열이면서 5.2:1이다. 대비 값은 VIS가 계산했다 `[사실 — 계산]`.
- 이 게임은 숫자가 많다. 적자 · 흑자 · 못 누름을 가를 색이 없으면 화면마다 따로 고르게 된다.
- **쓰는 규칙:** ① 표 · 숫자는 반드시 불투명한 크림 종이 위에 둔다(§12의 3번). 그림 위에 글자를 바로 얹지 않는다 ② 색만으로 뜻을 가르지 않는다 — 기호(▲ ▼) · 글자를 함께 쓴다 ③ 호박(`#EE9E39`) · 구리(`#CF7222`)는 종이 위 대비가 1.8 · 2.8:1이라 글자색으로 쓰지 않는다. 테두리 · 그림에만 쓴다.
- **대안:** (가) 지금 3색 그대로 — 강조색은 큰 글자에만. (나) 강조색만 고친다. (다) 이 제안(강조색 + 상태색 3).
- **리스크:** 종이 위에서 계산한 값이다. 실제 화면에서 램프 빛 그림 옆에 놓으면 다르게 보일 수 있다. 「한 화면 시험」에서 본다.
- **반론:** 상태색은 화면 설계(ARCH — P-REV-7 ②)가 정해져야 몇 개가 필요한지 안다. 지금 셋을 고르는 것은 이르다. → 그래서 시험에 올릴 **출발값**으로만 둔다. 벽돌 빨강은 따뜻한 화면에서 구리와 헷갈릴 수 있다 `[추정]`.
- **그림 옆에 놓고 본 결과(VIS 2026-12-22 — 확인용 합성, 저장소에 없음):** ① 빨강 글자와 구리색 버튼은 구분된다 ② **「좋음」 색을 바꿨다** — 처음 제안한 앞치마 초록(`#3E3920`)은 잉크색과 대비가 1.4:1뿐이라 검은 글자로 보였다. 잎 초록(`#456A22`)은 2.7:1이라 초록으로 읽힌다. 정지 그림 한 장 · 한 화면에서 본 것이고, 오너 판정은 「한 화면 시험」에서 한다.

## 4. 화면 구성 — 층을 나눈다

한 장면은 그림 한 장이 아니라 **층 6개**다. 시험 장면은 전부 한 장에 그려져 있어서 그대로는 게임에 쓸 수 없다(§10).

| 층(뒤 → 앞) | 내용 | 만드는 법 |
|---|---|---|
| ① 배경 | 하늘 · 언덕 | 한 장. 낮 그림만 |
| ② 건물 | 지붕 · 벽 · 바닥 · 들보. **설비가 없는 빈 방** | 건물마다 한 장 |
| ③ 설비 | 증류기 · 통 · 선반 · 병입 기계 | **물건마다 따로**(투명 배경). 플레이어의 선택에 따라 놓인다 |
| ④ 캐릭터 | 직원 · 방문객 | 부품을 코드로 움직인다(§6) |
| ⑤ 앞 층 | 난간 · 앞쪽 기둥 · 담쟁이 | 건물에서 잘라 낸다. 캐릭터가 그 뒤로 지나간다 |
| ⑥ 효과 · 화면 | 김 · 불빛 · 낮밤 / 패널 · 글자 | 코드 |

- **설비를 따로 그리는 이유:** 증류기 형태는 36조합이고, 2번째 증류기는 나중에 산다(#432). 숙성고 통은 90~150개가 들어오고 나간다. 건물 그림에 그려 넣으면 플레이어의 선택이 화면에 보이지 않는다
- 증류기는 **부품 4종을 겹친다** — 본체 3(숏 · 스탠다드 · 톨) · 라인 암 3(하향 · 수평 · 상향) · 보일 볼(있음/없음) · 응축기 2(쉘 앤 튜브 · 웜 텁) `[결정 #417]`. **그림 11장으로 36조합**이 된다(본체 3 + 보일 볼 달린 본체 3 + 라인 암 3 + 응축기 2 — 보일 볼을 따로 떼면 목 위에만 얹혀서 본체에 붙여 그렸다, §10.3). 조합마다 그리지 않는다
- 통은 **격자**에 놓는다(P-REV-7). 통 그림은 종류마다 1장이고 크기 · 각도가 같아야 한다
- **증류실은 두 층 높이로 둔다**(2차 시험 — 톨 본체 조합이 1층 천장을 뚫는다, §8.4 A). 발효조는 오른쪽 1 · 2층에 둔다 `[제안]`
- **건물은 따로따로 그린다**(오너 2026-12-07) — 증류동 · 숙성고 · 병입실 · 비지터 센터. 숙성고는 증류동의 2층이 아니라 **다른 건물**이다. 증류동에는 통을 두지 않는다
- 건물 사이를 옮겨 보는 방법(옆으로 밀기 · 건물 고르기)은 5단계에서 정한다 `[미결]` → `[제안 P-VIS-2]`(§4.1)

### 4.1 건물 사이를 옮겨 보는 방법 `[제안 P-VIS-2]`

**제안:** 건물을 **한 땅 위에 한 줄로** 세운다(왼쪽부터 증류동 · 숙성고 · 병입실 · 비지터 센터 `[순서는 제안]`). 화면에는 한 번에 건물 하나가 찬다. **옆으로 밀어** 옆 건물로 가고, 화면 아래의 **건물 바로가기**(건물 버튼 4개 · 숫자 키)로 한 번에 간다. 판매 · 재무처럼 건물이 없는 메뉴가 바로가기 줄에 어떻게 붙는지는 ARCH 몫이다(그림 일 0).

| 방법 | 어떻게 보이나 | 그림 쪽 일 | 좋은 점 | 걱정 |
|---|---|---|---|---|
| (가) 옆으로 밀기만 | 건물이 이어진 긴 띠를 밀어 본다 | 건물 사이 이음 · 배경을 따로 | 한 증류소로 느껴진다 | 끝에서 끝까지 멀다 |
| (나) 건물 고르기만 | 버튼을 누르면 화면이 바뀐다 | 0 — 지금 그림 그대로 | 가장 싸고 빠르다 | 건물이 서로 떨어진 그림으로 느껴진다 |
| **(다) 밀기 + 바로가기(제안)** | (가)에 바로가기를 더한다 | (가)와 같다 | 느낌과 속도를 함께 | (가)의 그림 일이 그대로 든다 |
| (라) 멀리서 본 전경에서 고르기 | 줄여 본 증류소 전체에서 건물을 누른다 | 전경 1장 또는 건물을 줄여 씀 | 증설이 한눈에 보인다 | 줄이면 붓 질감이 뭉개질 수 있다 `[추정]` |

- **근거:** ① 오너 의견 — 첫인상은 고급스러움 · 직원과 방문객이 걸어 다닌다. 사람이 건물 사이를 걸어 건너려면 건물이 이어져 있어야 한다 ② P-REV-7 ① 「공간이 메뉴」와 맞는다. 그 반론(「익숙한 사람에게 느리다」)을 바로가기가 받는다 ③ 숙성고는 증축하면 한 화면(150통)을 넘는다(§10.2) — 숙성고 안에서도 옆으로 밀어야 하므로 밀기는 어차피 필요하다.
- **그림 쪽 조건(이 제안이면 지킬 것):**
  1. 건물 한 채의 폭 = 기준 화면 폭 하나(§5.1). 숙성고만 증축분만큼 옆으로 길어진다.
  2. 배경(하늘 · 언덕)을 건물에서 **떼어 따로 한 장**으로 둔다(§4 ①). 지금 시험 그림은 한 장에 함께 있다 `[사실 — 2026-12-22 확인]`. **창문 안의 풍경도 그려져 있다** — 증류동 창 3개는 유리 자리를 뚫어야 뒤의 배경이 보인다.
     - 지금 두 건물은 그대로 이어 붙지 않는다 `[사실]`: 바닥선이 다르고(증류동 842px · 숙성고 806px, 시험판 값), 하늘 · 언덕의 그림도 이어지지 않는다. 건물을 다시 뽑을 때 **바닥선 높이를 하나로 정한다**.
     - 숙성고 왼쪽 끝벽과 문은 **비스듬히(원근 있게)** 그려져 있다. §2의 「원근 없음」과 어긋난다 `[사실]`. 작은 차이라 시험에는 지장이 없다. 게임용으로 다시 뽑을 때 고칠지 정한다.
  3. 건물의 왼쪽 · 오른쪽 끝이 벽으로 닫혀 있어야 한다. 건물 사이는 마당 한 칸(이음 그림 0 ~ 1장)으로 띄운다.
  4. 화면이 기준보다 넓으면(§5.1 `expand`) 옆 건물이 조금 보인다 — 이음이 어색하면 눈에 띈다.
  5. **누를 자리를 가장자리에 몰지 않는다**(ARCH 검토 2026-12-19) — 증류기 · 통 선반 · 문처럼 누르는 물건은 화면 위아래 띠와 한쪽 옆(패널이 열리는 자리)을 피해 놓는다. 늘 보이는 줄 · 바로가기 줄 · 열린 패널이 그림을 덮기 때문이다. 띠의 정확한 폭은 ARCH가 단계 G에서 정한다.
  6. **숙성고 증축분은 오른쪽으로만 붙는다 — 왼쪽 끝벽은 고정한다**(ARCH 검토). 그래야 이웃 건물 · 마당 이음이 증축 때마다 움직이지 않는다. 바로가기로 갔을 때 어느 쪽 끝에 서는지는 조작 사양 몫이다.
- **장수 영향:** 배경 1 · 마당 이음 0 ~ 1. 목록표([vis-asset-list.md](vis-asset-list.md) 2.1절)의 배경 1장에 이미 들어 있다.
- **리스크:** (나)보다 그림 일이 많다. 건물마다 따로 뽑은 그림의 땅 높이 · 빛이 어긋나면 이어 붙였을 때 드러난다.
- **반론:** 「한 화면 시험」은 증류동 하나만 본다(§13.3). 건물이 하나일 때는 어느 방법이든 같다 — **지금 정하지 않아도 시험에는 지장이 없다.** 정해야 하는 때는 두 번째 건물 그림을 「게임용」으로 다시 뽑기 전이다. 먼저 (나)로 만들고 나중에 (다)로 올리는 길도 있다(배경을 떼는 일만 미리 해 두면 된다).
- **경계:** 조작 사양 전체(끌기 · 휠 · 패드 · 확대)와 P-REV-7의 채택은 ARCH · 오너 몫이다. 이 절은 그림이 지킬 조건까지만 적는다.

## 5. 에셋 규격

| 항목 | 규격 |
|---|---|
| 기준 화면 | 1920 × 1080 `[결정 #552 — 「한 화면 시험」용 기준]` — §5.1 |
| 장면 원본 | 가로 3,840px 이상을 목표로 한다. 시험 장면은 1,672px라 그대로는 흐려진다 → 확대(업스케일) 방법은 조사했으나 검증된 것을 찾지 못했다([vis-research.md](vis-research.md) 4절) — §5.1 |
| 파일 | 배경 · 건물은 WebP 또는 PNG, 설비 · 캐릭터 · 앞 층은 **투명 배경 PNG** |
| 이름 | `scene_<건물>_<층>.png` · `equip_<종류>_<부품>.png` · `char_<이름>_<부품>.png` |
| 기록 | 그림마다 **쓴 프롬프트 · 날짜 · 첨부한 기준 그림 · 뽑은 뒤 사람이 고친 것**(자르기 · 색 맞춤 · 다시 그린 부분)을 표로 남긴다 |

- 기록을 남기는 이유: 같은 그림을 다시 뽑을 수 있어야 하고, Steam의 AI 생성 콘텐츠 공개에 답할 근거가 된다. Steam 콘텐츠 설문은 게임에 실린 AI 생성 콘텐츠를 「자세히 적으라」고 한다 `[사실 — Steamworks 문서, 2026-12-19 확인]`([vis-research.md](vis-research.md) 1절). 「사람이 고친 것」 칸은 그 답에 쓰려고 더했다(VIS 2026-12-19)

### 5.1 기준 해상도와 확대 `[결정 #552 · 임시 P-VIS-3]`

> **오너가 정했다**(2026-12-19 PM 세션 「권장안대로」 — [결정 #552]). **「한 화면 시험」용 기준이다** — 화풍을 도트로 되돌리면 다시 잡는다. **정해지지 않은 것:** Steam Deck · 4K 전용 그림 · 울트라와이드 · ChatGPT 밖 확대 도구. 아래 표에서 「사람 키」와 「나중으로 미룸」 줄, 글자 크기는 결정에 들어 있지 않다(제안 · ARCH 몫).

**정한 값:**

| 항목 | 값 | 근거 |
|---|---|---|
| 기준 화면 | **1920 × 1080** | Godot 공식 문서가 도트가 아닌 2D 데스크톱 게임에 권하는 값 `[사실]` |
| 늘이기 방식 | `canvas_items` · 화면비 `expand` | 같은 문서. 화면이 넓으면 검은 띠 대신 보이는 범위가 늘어난다 |
| 가장 작은 창 | 1280 × 720에서 패널 글자가 읽혀야 한다 | **폭** 1,280은 웹 판의 검사 폭([결정 #526])에 맞췄다. **높이** 720은 #526에서 온 것이 아니다(웹 검사는 폭만 보고 세로로 밀린다) — 16:9 최소 창에서 세로로 밀지 않고 본다는 **새 조건**이다 `[제안 · ARCH 검토 반영]` |
| 사람 키 | 기준 화면에서 **약 170 ~ 190px** | §10.3의 145 ~ 165px(화면 폭 1,672 기준)를 1920으로 옮긴 값(× 1.15) |
| 그림 원본 | 건물 · 배경은 **가로 3,840px 목표**(그대로) · 밉맵을 켠다 | 4K 화면에서 흐리지 않게. 줄여 보일 때 거칠어지지 않게 `[사실 — 같은 문서]` |
| 확대 방법 | **먼저 키우지 않고 쓴다 → 모자라면 더 크게 다시 뽑는다.** 확대 전용 도구는 오너가 허락하면 견줘 본다 | 도구 · 장수를 늘리지 않는다([결정 #442]) |
| 나중으로 미룸 | Steam Deck(1280 × 800) · 4K 전용 그림 · 울트라와이드 | 출시 범위가 정해진 뒤 |

- **이 조건이 글자 크기를 정한다(ARCH 검토 2026-12-19):** `canvas_items`는 1280 × 720에서 화면 글자도 0.667배로 줄인다. 그래서 「1280 × 720에서 읽힌다」는 곧 「기준 화면에서 본문 글자가 약 21 ~ 24px 이상(줄면 14 ~ 16px)」이라는 뜻이다. 패널 · 글자 크기, 또는 화면 글자만 따로 배율을 두는 방법은 ARCH(단계 G) 몫이다 — 패널 여백을 잡을 때 이 크기를 전제로 한다.
- **대안:** (가) 기준 3840 × 2160 — 더 또렷하지만 지금 그림(1,672px)은 2.3배 모자라고 메모리가 는다. (나) 기준 1280 × 720 — 지금 그림이 남지만 큰 화면에서 흐리다.
- **리스크:** ① ChatGPT가 가로 3,840px 그림을 내주는지 확인하지 못했다 `[확인 불가]`. 못 내면 「원본 3,840」은 달성할 수 없는 목표다 ② 붓 질감을 1.15배 넘게 늘렸을 때 얼마나 흐려지는지 그림으로 보지 않았다.
- **반론:** 화풍을 도트로 되돌리면 이 값은 모두 바뀐다(도트는 `viewport` + 정수 배율 · 낮은 기준 해상도 — §13.1). 「한 화면 시험」 전에 정하는 것은 이를 수 있다. → 그래도 지금 제안하는 까닭: 시험 화면을 어떤 크기로 만들지 정해야 시험을 준비할 수 있다. **건물을 더 뽑기 전에는 반드시 정해야 한다**(뒤에 바꾸면 건물 4장을 다시 뽑는다).

## 6. 캐릭터 규격

### 6.1 그리는 법
- **옆모습 한 방향(오른쪽을 봄)만** 그린다. 왼쪽으로 걸을 때는 코드가 뒤집는다
- **부품 6종**으로 나눈다 — 머리 · 몸통 · 위팔 · 아래팔(손 포함) · 허벅지 · 종아리(신발 포함)
  - 시험에서는 팔 · 다리를 좌우 한 벌씩 10개로 뽑았지만 좌우가 거의 같았다. **한쪽만 뽑고** 먼 쪽 팔다리는 코드로 어둡게 칠한다(밝기 72%)
- 관절 쪽은 **넉넉히 겹치게** 그린다 — 위팔 아래 · 허벅지 위가 옷에 가려지도록

### 6.2 크기와 관절 (시험판에서 맞춘 값)
| 부품 | 배율(몸통 = 1) | 관절 위치(부품 가로 · 세로 비율) |
|---|---|---|
| 머리 | 0.56 | 목 (0.42, 0.90) |
| 몸통 | 1.00 | 목 (0.52, 0.07) · 어깨 (0.22, 0.30) · 엉덩이 (0.46, 0.86) |
| 위팔 | 0.72 | 어깨 (0.50, 0.18) |
| 아래팔 | 0.72 | 팔꿈치 (0.42, 0.12) |
| 허벅지 | 0.78 | 엉덩이 (0.50, 0.08) |
| 종아리 | 0.78 | 무릎 (0.38, 0.06) |

- 화면에서 키는 **165px 안팎**(장면 가로 1,672px 기준 — 증류기 높이의 60% 정도)이다. 시험판의 슬라이더로 바꿔 볼 수 있다
- AI가 뽑은 부품은 서로 크기 비율이 맞지 않는다. 캐릭터마다 위 표를 다시 맞춰야 한다

### 6.3 동작과 인원 (범위를 좁게 잡는다)
| 구분 | 처음 범위 | 나중 |
|---|---|---|
| 동작 | 걷기 · 서 있기 | 작업 동작 1개(밸브 돌리기 등), 물건 들기 |
| 직원 | 2명(증류 · 숙성고) — 외형은 묶음에서 나온다 | 전문가 1인(#316), 사무직 |
| 외형 묶음 | 2종 — 영미권 · 동아시아계. 묶음마다 머리 4개, 몸은 함께 쓴다(§6.4) | 다른 지역 묶음, 옷 고르기 |
| 방문객 | 3명 — 머리 · 옷 색만 바꿔 수를 늘린다 | 계절 옷 |

- 캐릭터는 **분위기를 만드는 장식**이다. 게임 규칙(직원 수 · 방문객 수)을 정확히 세어 보여 주지 않는다 `[제안]` → 다듬은 안은 `[제안 P-VIS-5]`(§6.5)

### 6.4 외형 묶음 — 국가별로 고른다 `[결정 #479 · 세부는 제안]`

오너 결정(2026-12-07 — 「①번으로 한다」 · 「둘 다 권장안대로」): 캐릭터를 고를 수 있게 한다. **직원들의 외형도 국가별로 고른다.** 기본 외형은 두 종류만 먼저 만든다. **정해진 것은 세 가지다** — ① 국가(입지)마다 기본 묶음이 있고 판 시작 때 바꿀 수 있다 ② 영미권 · 동아시아계 두 묶음을 먼저 만든다 ③ 외형만 바뀌고 규칙 · 수치에는 영향이 없다. 아래에서 `[제안]`이 붙은 항목(방문객 · 머리 수)은 아직 제안이다.

| 묶음 | 쓰는 곳 | 상태 |
|---|---|---|
| **영미권** (영국 · 미국 등) | 스코틀랜드 · 미국 입지 등 | 직원 한 벌 시험 완료(2026-12-07) |
| **동아시아계** (한국 · 일본 등) | 한국 · 일본 입지 등. 한국인을 기준으로 그린다 | 머리 1개 시험 완료(2026-12-07) — 영미권과 같은 몸에 맞았다 |

- 묶음 이름은 문서 · 화면에서 **지역 이름**(영미권 · 동아시아계)으로 적는다. 오너 지시의 「앵글로색슨 / 몽골리안」과 같은 구분이다 — 인종 분류 용어는 화면에 쓰지 않는다
- **적용 범위:** 묶음 하나가 그 증류소의 **대표와 직원 전원**에 적용된다. 방문객은 입지의 묶음을 따르되 섞을 수 있다 `[제안]`
- **누가 고르나(오너 2026-12-07 — ①안):** 국가(입지)마다 기본 묶음이 정해지고, **플레이어가 판 시작 때 바꿀 수 있다.** 검토한 대안: 국가가 정하면 못 바꾼다 · 국가와 상관없이 자유롭게 고른다
- **효과:** 외형만 바뀐다. 게임 규칙 · 수치에 영향이 없다
- **만드는 법:** 몸(앞치마 · 바지 · 신발)은 두 묶음이 **한 벌을 함께 쓰고 머리만 바꾼다.** 묶음 안에서 사람을 늘릴 때도 머리만 더 뽑는다(§8.2). 여성은 몸통이 달라 한 벌을 따로 뽑는다
- **묶음마다 처음 만들 머리:** 4개 — 젊은 남 · 여, 나이 든 남 · 여 `[제안]`. 두 묶음이면 머리 8개 + 몸 2벌(남 · 여)
- **근거:** 첫 시장이 한국이다(#442). 한국 입지의 직원이 모두 서양인이면 어색하다. 반대로 스코틀랜드 입지([scotland.md](scotland.md))에는 영미권 묶음이 맞다
- **리스크:**
  1. 두 종류로는 모든 나라를 덮지 못한다(다른 나라 설계는 [결정 #431] 뒤). 묶음을 더하는 구조로 두고, 처음에는 둘만 만든다
  2. 인물 묘사가 과장되면 불쾌감을 준다 → 프롬프트에 「과장 금지」를 넣는다(§8.2)
  3. 묶음 × 성별 × 나이 × 옷 × 동작으로 그림이 곱으로 늘어난다 → 머리만 바꾸는 방식과 「묶음마다 머리 4개」로 막는다

### 6.5 캐릭터는 수치를 보여 주나, 장식인가 `[제안 P-VIS-5]`

**제안: 「장식이되 거짓말은 하지 않는다」.** 정확한 수는 패널이 보여 주고, 캐릭터는 분위기를 만든다. 다만 **있다 · 없다는 게임 상태와 맞춘다.**

| 무엇 | 규칙 |
|---|---|
| 대표 | 대표(플레이어) 1명은 **늘 있다** — 증류동에 선다. 묶음(§6.4)의 머리 · 몸을 쓴다 |
| 직원 | 대표 말고 건물마다 **0 ~ 2명**까지만 걷는다. 그 건물의 일을 맡은 직원이 0명이면 0명 · 1명이면 1명 · 2명 이상이면 2명 |
| 방문객 | 비지터 센터를 지은 뒤에만 나온다. 수는 「적다 · 보통 · 많다」 세 단계(1 · 2 · 3명) |
| 정확한 수 | 패널의 숫자로만 보인다. 캐릭터를 세어서 알게 하지 않는다 |
| 누르기 | 캐릭터를 눌러도 아무 일이 없다(처음 범위). 직원 관리는 패널에서 한다 |

- **근거:** ① 캠페인은 직원 수가 적다 — 시작 직원은 창업 **영업** 1명뿐이고(`scenarios.ts` `FOUNDING_SALES`) 채용은 잠겨 있다가 11년 차에 전문가 1명이 열린다 `[사실 — 코드]`. 정확히 세어 보여 줄 만큼 수가 변하지 않는다 ② 정확히 1:1로 가면 역할 5종(`StaffRole`)마다 옷이 필요해 그림이 는다(목록표 2.6절 — 「나중」 3 ~ 4벌이 「처음」으로 올라온다) ③ 완전한 장식이면 직원이 없는데 사람이 걷는 화면이 나온다 — 화면이 게임과 어긋나 보인다.
- **대안:** (가) 완전한 장식 — 늘 2명이 걷는다. 가장 싸다. (나) 정확히 보여 준다 — 직원 한 명이 캐릭터 한 명 · 역할마다 옷 · 누르면 그 직원의 정보. (다) 이 제안.
- **리스크:** 「2명 이상이면 2명」은 3명째부터 화면에 변화가 없다. 직원을 늘린 보람이 눈에 보이지 않는다.
- **반론:** 직원을 뽑고 키우는 것이 후반의 재미가 되면(상세 HR — 지금은 범위 밖, [결정 #459]) (나)가 맞다. 그때는 캐릭터가 「공간이 메뉴」(P-REV-7 ①)의 한 부분이 된다. → 이 제안은 한국 캠페인(지금 범위)에 한정한다. HR이 열리면 다시 본다.
- **§6.3과 어긋나는 곳 `[사실]`:** §6.3의 처음 범위는 「직원 2명(증류 · 숙성고)」인데, 캠페인 시작 때 증류 · 숙성고 직원은 없다(영업 1명뿐). 이 제안대로면 증류동에 걷는 사람은 **대표 1명**이다. §6.3의 2명을 「대표 + 직원 1명」으로 읽거나, (가) 완전한 장식으로 가야 2명이 걷는다.
- **「한 화면 시험」에는:** §13.3은 「직원 2명」을 올린다고 정했다([결정 #478]의 일부). 시험에서는 그대로 2명을 걷게 하고, 이 어긋남을 시험 준비서에서 오너께 알린다.

## 7. 움직임은 코드로

| 효과 | 방법 | 시험판 |
|---|---|---|
| 걷기 | 부품 회전(엉덩이 ±29° · 무릎 굽힘 · 팔은 다리와 반대) + 디딘 발이 미끄러지지 않게 속도를 보폭에 맞춘다 | 있음 |
| 램프 깜빡임 | 램프 자리에 빛을 더한다 | 있음 |
| 낮밤 | 푸른 색을 곱하고 램프 빛을 키운다 | 있음 |
| 김 · 연기 | 파티클 | 없음 |
| 계절 | 배경 층의 색을 바꾼다. 눈 · 낙엽은 파티클 | 없음 |

- Godot에서는 Skeleton2D / AnimationPlayer · CanvasModulate · GPUParticles2D가 같은 일을 한다

## 8. 프롬프트 템플릿

### 8.1 장면 · 설비 · 캐릭터 · 병

**모든 그림은 기준 그림(시험 장면)을 첨부한 채로 뽑는다.** 아래 문장에서 `[ ]`만 바꾼다.

**공통 꼬리말** (모든 프롬프트 끝에 붙인다)
```
painterly oil texture with visible brush strokes, no outlines, warm lamp light from upper left,
palette of copper, amber, oak brown, cream plaster and olive green, no pure black,
no text, no logos, no numbers, match the attached reference image exactly in style
```

**건물(빈 방)**
```
Side cutaway view of [a two-storey stone and timber still house], flat orthographic side view,
no perspective, empty rooms with no equipment and no people, clear flat floor band on each storey,
16:9, [공통 꼬리말]
```

**설비 한 개**
```
[A copper pot still with a tall neck and a downward lyne arm], flat side view, single object,
transparent background, no floor, no shadow on the ground, [공통 꼬리말]
```

**캐릭터 부품**
```
Small game character, [distillery worker in a dark green apron, brown trousers, leather boots],
side view facing right, separated body parts laid out without overlap on a transparent background:
head, torso, one upper arm, one forearm with hand, one thigh, one lower leg with boot.
Each joint end extends a little so parts can overlap. [공통 꼬리말]
```

**병 · 라벨 (판화풍)**
```
[A whisky bottle label], vintage engraving style, fine line hatching, cream paper,
dark brown ink with one copper accent, blank areas for the name and age, no text, transparent background
```

**수정할 때:** 「같은 그림에서 [빛의 방향]만 바꿔 줘」처럼 **한 번에 한 가지만** 고친다. 여러 가지를 함께 고치면 화풍이 흔들린다 `[추정]`

### 8.2 캐릭터를 같은 형태로 더 뽑기 (동아시아계 묶음 — 한국인 기준)

**두 경우 모두 처음 뽑은 직원 부품 그림을 첨부한다.** 그래야 화풍 · 크기 · 배치가 이어진다.

**(가) 머리만 바꾸기 — 권장.** 몸은 그대로 쓰므로 가장 싸고 일관성이 높다. **2026-12-07에 이 프롬프트로 한 번에 통과했다**(§10)
```
Using the attached character part sheet as the exact style and size reference,
draw ONLY a new head part to replace the head in the sheet:
[a Korean man in his mid-30s, short neat black hair, clean-shaven, calm and confident expression].
Strict side profile facing right, same head size, same neck and white shirt collar cut as the reference
so it fits the same torso. Skin tone that matches the forearms in the reference sheet.
Natural, realistic Korean facial features, no exaggeration, no caricature.
Single object, transparent background, no shadow.
painterly oil texture with visible brush strokes, no outlines, warm light from upper left, no text
```

`[ ]` 안만 바꿔 다른 인물을 뽑는다.
| 인물 | `[ ]` 안에 넣을 말 |
|---|---|
| 한국인 남성 대표 | `a Korean man in his mid-30s, short neat black hair, clean-shaven, calm and confident expression` |
| 한국인 여성 대표 | `a Korean woman in her mid-30s, black hair tied back in a low bun, calm and confident expression` |
| 한국인 장인(나이 든 직원) | `a Korean man in his 60s, short gray hair, weathered kind face, slight smile` |
| 한국인 젊은 직원 | `a Korean woman in her 20s, black bob haircut, bright attentive expression` |

**(나) 한 벌 전체를 같은 배치로 뽑기.** 여성 대표처럼 몸이 달라야 할 때, 또는 (가)의 머리가 몸과 어울리지 않을 때 쓴다.
```
Recreate the attached character part sheet with the SAME layout, the same 10 parts in the same order
and positions (top row: head, torso, upper arm, forearm with hand, upper arm;
bottom row: forearm with hand, thigh, lower leg with boot, thigh, lower leg with boot),
the same part sizes, the same side view facing right, the same clothing
(cream shirt with rolled sleeves, dark green apron, brown trousers, dark leather boots).
Change only the person: [a Korean woman in her mid-30s, black hair tied back in a low bun,
calm and confident expression], with matching skin tone on the hands and forearms
[and a torso shaped for a woman].
Natural, realistic Korean facial features, no exaggeration, no caricature.
Parts must not overlap. Transparent background, no shadows.
painterly oil texture with visible brush strokes, no outlines, warm light from upper left, no text
```

- 배치를 그대로 두는 이유: 부품 위치와 크기가 같으면 §6.2의 배율 · 관절 값을 다시 맞추지 않아도 된다 `[추정 — 뽑아 봐야 안다]`
- 뽑은 뒤 볼 것: 머리 크기와 목 자리가 첫 캐릭터와 같은가 · 피부색이 팔과 맞는가 · 얼굴이 과장되지 않았는가
- 동아시아계 묶음은 한국인을 기준으로 그리고 한국 · 일본 등에서 함께 쓴다(오너 2026-12-07). 영미권 묶음의 사람을 늘릴 때는 같은 틀에서 `Korean`을 `British` 등으로 바꾼다

### 8.3 화풍 확정 시험용 프롬프트 (§11의 1 · 2번)

**네 가지 모두 시험 장면(증류동)을 첨부한 채로 뽑는다.** 2-나만 2-가의 결과를 첨부한다. 끝의 「공통 꼬리말」은 §8.1의 것이다.

**1-가. 증류동 빈 방 — 시험 장면을 고쳐서 만든다(권장).** 건물이 그대로 남아 일관성이 가장 높다.
```
Edit the attached image. Keep the building exactly as it is: same stone walls, timber frame,
green slate roof, chimneys, windows, hanging lamps, floors, upper-floor railing, ivy, sky and landscape,
same camera, same image size, same painterly style.
Remove everything that is not part of the building:
ground floor - all three copper stills, their stone plinths, the condensers and every copper pipe;
upper floor - all casks, cask racks, shelves, bottles, sacks and crates.
Where the objects were, continue the plain plaster wall, the green tile band and the stone floor
naturally, lit by soft warm lamp light. Leave no shadows or marks from the removed objects.
Do not add any new objects, people, text or signs.
```

**1-나. 증류동 빈 방 — 새로 뽑는다.** 1-가에서 지운 자리가 얼룩지거나 건물이 바뀔 때 쓴다.
```
Side cutaway view of the same two-storey stone and timber still house as in the attached reference,
flat orthographic side view, no perspective, same green slate roof, chimneys, arched windows and hanging lamps.
All rooms completely empty: the ground floor is one open still hall with a stone floor and a green tile band
on the wall; the upper floor is an open fermentation gallery with a wooden floor and a wooden railing.
No equipment, no casks, no pipes, no furniture, no people. Clear flat floor band on each storey.
16:9, [공통 꼬리말]
```

**2-가. 증류기 한 대(기준 조합: 스탠다드 본체 + 수평 라인 암 + 쉘 앤 튜브).** 부품 그림의 기준이 된다.
```
Using the attached image as the exact style reference, draw ONE copper pot still as a single game object:
an onion-shaped pot on a low round stone plinth, a round brass manhole door on the front,
a standard swan neck of medium height, a horizontal lyne arm going to the right,
connected to an upright copper shell-and-tube condenser standing on the right.
Flat side view, no perspective, the whole object visible, nothing cropped.
Transparent background, no floor, no wall, no cast shadow on the ground, no extra pipes, no people.
[공통 꼬리말]
```

**2-나. 증류기 부품 9개(36조합용).** 2-가의 결과를 첨부한다.
```
Using the attached pot still as the exact style, scale and color reference, draw a parts sheet
for a modular pot still. Nine separate parts laid out in three rows, not touching, all at the SAME scale,
flat side view, transparent background, no shadows, no labels:
Row 1 - three still bodies (pot and neck in one piece, each on the same low stone plinth, each neck ending
in the same size open collar at the top): (1) a short, fat pot with a short wide neck;
(2) a standard onion pot with a medium swan neck; (3) a tall, slim pot with a long narrow neck.
Row 2 - three lyne arms, each with the same size collar at both ends: (4) sloping downward to the right;
(5) horizontal; (6) sloping upward to the right.
Row 3 - (7) a boil ball: a round copper bulge section that fits between a pot and its neck;
(8) an upright copper shell-and-tube condenser; (9) a worm tub: a large wooden vat with iron hoops
and a copper pipe entering at the top.
[공통 꼬리말]
```

**3. 숙성고 건물(별도) 빈 방.**
```
Using the attached image as the exact style reference, draw a different building of the same distillery:
a traditional whisky maturation warehouse.
Side cutaway view, flat orthographic side view, no perspective. A long, low, single-storey stone building
with the same green slate roof, exposed dark timber roof trusses, thick stone walls, small windows,
one wide wooden double door in the left end wall, and a packed earth and stone floor.
Inside: ONE large open hall, completely empty - no casks, no racks, no shelves, no people.
Plain whitewashed stone back wall, a few hanging lamps with soft warm light.
The hall must be wide and tall enough for racks six casks high, with a clear flat floor band at the bottom.
Same landscape and evening sky outside as the reference. 16:9, [공통 꼬리말]
```

**4. 통 한 종 — ex-버번 배럴 200L.** 숙성고에서는 통의 마구리(둥근 면)가 앞을 본다.
```
Using the attached image as the exact style reference, draw one whisky cask as a game object,
shown twice at the same scale, side by side, not touching:
left - end-on view: the round cask head facing the viewer, a perfect circle, oak head boards,
a ring of stave ends and one steel hoop around the rim;
right - side view: the same cask lying on its side, bulging oak staves, six dark steel hoops, bung on top.
It is an American oak ex-bourbon barrel (200 litres): medium honey-brown oak, slightly worn.
Blank wood only: no stencils, no letters, no numbers, no logos, no chalk marks.
Flat orthographic views, no perspective. Transparent background, no floor, no rack, no cast shadow.
[공통 꼬리말]
```

**5. (덤) 통 선반 한 칸.** 통을 격자로 놓을 때 받침이 된다. 코드가 옆 · 위로 이어 붙인다.
```
Using the attached image as the exact style reference, draw one module of a wooden cask rack as a game object:
two dark oak upright posts and two horizontal rails forming a single square bay that holds one cask end-on.
Designed to repeat seamlessly left-right and up-down. Flat front view, no perspective, empty (no cask).
Transparent background, no floor, no cast shadow. [공통 꼬리말]
```

| 뽑은 뒤 볼 것 | 기준 |
|---|---|
| 증류동 빈 방 | 건물이 시험 장면과 같은가 · 지운 자리에 얼룩 · 그림자가 없는가 · 새 물건이 생기지 않았는가 |
| 증류기 | 바닥 · 벽 없이 **물건만** 투명 배경으로 나왔는가 · 빈 방에 얹었을 때 빛과 크기가 맞는가 |
| 증류기 부품 | 9개가 떨어져 있는가 · 본체 셋의 목 끝과 라인 암의 이음 크기가 같은가(다르면 코드에서 배율로 맞춘다) |
| 숙성고 | 증류동과 한 증류소로 보이는가 · 안이 비어 있는가 · 통 6단이 들어갈 높이인가 |
| 통 | 마구리가 **정원**인가 · 글자가 없는가 · 사람 키(165px)에 견줘 지름 60px 안팎으로 줄여도 알아볼 수 있는가 |

- 통 6단 · 지름 60px의 근거: 소규모 숙성고 90통은 15열 × 6단, 표준 150통은 25열 × 6단으로 화면 폭(1,672px) 안에 들어간다 `[제안 — 화면 설계는 5단계]`
- 증류동 2층은 통이 빠진 자리에 **발효조**(설비 종류: 증류기 · 발효조 · 숙성고)를 두는 것을 제안한다 `[제안]`
- 보일 볼을 따로 뗀 부품(7)이 본체에 자연스럽게 끼워지지 않으면, 본체를 「보일 볼 있음 / 없음」 6장으로 뽑는다(그림 9장 → 11장)

### 8.4 2차 보완 프롬프트 (2026-12-07 2차 시험에서 나온 치수 · 구조 문제 — 세 가지 모두 한 번에 통과, §10.3)

화풍은 그대로 두고 **치수와 이음만** 고친다. 근거는 §10의 2차 시험 표다.

**A. 증류동 — 증류실을 두 층 높이로.** 1-가로 만든 빈 방 그림을 첨부해 고친다. 톨 본체 + 보일 볼 + 상향 라인 암이 1층 천장을 뚫기 때문이다.
```
Edit the attached image. Keep the building, roof, walls, windows, lamps, sky, camera and painterly style
exactly as they are. Change only this: in the left two thirds of the building (from the left wall to the
second main post), remove the upper floor, its floor beam and its railing, so that this part becomes ONE
double-height still hall open from the stone floor up to the roof beams. Continue the plaster wall and the
timber posts naturally up the full height. The right third keeps its upper gallery and railing as it is.
Do not add any objects, people or text.
```

**B. 증류기 부품 2차 — 굽은 라인 암 3개 + 보일 볼 달린 본체 3개.** 1차 부품 그림과 증류기 한 대 그림을 함께 첨부한다.
```
Using the attached parts sheet and the attached complete pot still as the exact style, scale and color
reference, draw six more parts for the same modular pot still. Two rows, not touching, SAME scale as the
attached parts sheet, flat side view, transparent background, no shadows, no labels:
Row 1 - three lyne arm pieces. Each piece starts on the left with a collar facing DOWN (it sits on top of
a still neck), rises and bends over like a swan neck exactly as in the complete still, then runs to the
right: (1) sloping downward; (2) level; (3) sloping upward. Each piece ends on the right with an elbow
turning DOWN and a collar facing down. Same pipe thickness and collar size as the attached parts.
Row 2 - the same three still bodies as in the attached sheet (short and fat, standard, tall and slim),
each on the same stone plinth, but each with a boil ball: a round copper bulge between the pot and the neck.
All three necks must end in the SAME size collar as the standard body in the attached sheet.
[공통 꼬리말]
```

**C. 숙성고 — 더 높게, 뒷벽을 비운다.** 숙성고 그림을 첨부해 고친다. 지금 높이로는 사람 키 165px에서 통이 4단(76통)만 들어간다.
```
Edit the attached image. Keep the same building style, stone walls, green slate roof, timber trusses,
lamps, landscape, sky, camera and painterly style. Change only this:
make the hall about one and a half times taller by raising the roof and trusses, so the plain whitewashed
back wall is much taller; remove the double door and all windows from the back wall so the whole back wall
is one clean empty surface from the left wall to the right wall; put a wide wooden double door in the
left end wall instead. Keep the hanging lamps just under the trusses. Keep the hall completely empty.
Do not add any objects, people or text.
```

- 세 가지 모두 「바꿀 것 하나」만 요청한다. 결과가 흔들리면 §8.3의 1-나 · 3번처럼 새로 뽑는다
- B의 본체 3개가 1차 본체와 크기가 다르게 나오면, 코드에서 받침돌 폭을 기준으로 배율을 맞춘다

### 8.5 남은 보완 프롬프트 (§11의 3-2 · 3-4)

**D. 숏 본체(보일 볼 없음) 다시.** 2차 부품 그림(굽은 라인 암 3 + 보일 볼 본체 3)을 첨부한다. 지금 숏 본체는 목 끝이 넓어(139px) 라인 암과 맞지 않는다.
```
Using the attached parts sheet as the exact style, scale and color reference, draw ONE more part
for the same modular pot still: the short, fat still body WITHOUT a boil ball.
It is the same short body as in the attached sheet - same wide low pot, same round brass manhole door,
same low stone plinth, same size - but with no ball: the shoulder of the pot narrows directly into
a short neck. The neck must end in a collar of exactly the SAME size as the collars on top of the
three bodies in the attached sheet, so the same lyne arm pieces fit on it.
Single object, flat side view, same scale as the attached sheet, transparent background, no shadow.
[공통 꼬리말]
```

**E-가. 증류실 램프를 높게(권장).** 두 층 높이 증류실 그림을 첨부해 고친다. 낮게 매달린 램프 2개가 증류기 자리와 겹친다.
```
Edit the attached image. Keep everything exactly as it is: building, roof, walls, windows, posts,
gallery, floor, sky, camera and painterly style. Change only this: the two lamps that hang low on long
cords in the double-height hall must hang high instead - shorten their cords so both lamps sit just
under the roof beam, at the same height as the other high lamps. Repaint the plaster wall where the long
cords and the low lamps were, with soft warm light. The lamp under the gallery on the right stays as it is.
Do not add or remove anything else.
```

**E-나. 램프를 건물에서 떼어 따로 둔다(대안).** 설비 자리가 늘어 E-가로도 겹칠 때 쓴다. 두 장을 뽑는다 — 램프가 없는 건물, 램프 한 개.
```
Edit the attached image. Keep everything exactly as it is. Change only this: remove all hanging lamps
and their cords, and repaint the wall and beams behind them. Keep the warm light on the walls and floor.
Do not add anything.
```
```
Using the attached image as the exact style reference, draw ONE hanging lamp as a game object:
the same dark metal shade with a warm glowing bulb as in the reference, with a short cord at the top.
Flat front view, transparent background, no wall, no cast shadow, no glow painted around it
(the glow is added by the game). [공통 꼬리말]
```

**F. 여성 한 벌.** 처음 뽑은 직원 부품 그림과, 이미 통과한 동아시아계 여성 머리를 함께 첨부한다.
```
Recreate the first attached image (the character part sheet) as a WOMAN's version, with the SAME layout:
the same 10 parts in the same order and positions (top row: head, torso, upper arm, forearm with hand,
upper arm; bottom row: forearm with hand, thigh, lower leg with boot, thigh, lower leg with boot),
the same side view facing right, and the same clothing: cream shirt with rolled sleeves,
dark green apron tied at the waist, brown trousers, dark leather boots.
Each part must keep the SAME height and the same joint positions as the matching part in the first image,
so the parts are interchangeable; only the shapes change to a woman's build: narrower shoulders,
a slimmer waist and torso, slimmer arms and legs, slightly smaller hands and boots.
For the head, use the woman in the second attached image: the same face, the same black hair in a low bun,
the same collar. Skin tone of the hands and forearms must match her face.
Natural, realistic proportions, no exaggeration. Parts must not overlap or touch.
Transparent background, no shadows. [공통 꼬리말]
```

| 뽑은 뒤 볼 것 | 기준 |
|---|---|
| 숏 본체 | 목 끝 이음이 다른 본체와 같은 크기인가(시험판에서 라인 암을 얹어 본다) · 받침돌 · 문이 같은가 |
| 램프 | 건물의 다른 곳이 바뀌지 않았는가 · 줄과 램프가 있던 자리에 얼룩이 없는가 |
| 여성 한 벌 | 부품 10개가 같은 자리 · 같은 높이인가 · 남성 한 벌과 나란히 걸려도 같은 그림체인가 · 머리가 첨부한 머리와 같은 사람인가 |

- F에서 머리가 달라지면 머리는 버리고 이미 통과한 머리를 쓴다. 필요한 것은 몸 9부품이다
- F의 부품 높이가 달라지면 §6.2의 배율 · 관절 값을 여성 한 벌용으로 한 번 더 맞춘다

## 9. 합격 기준

그림을 한 장 뽑을 때마다 본다. 하나라도 「아니오」면 쓰지 않고 다시 뽑는다.

- [ ] 기준 장면 옆에 놓았을 때 **한 사람이 그린 것처럼** 보이는가
- [ ] 시점이 정면 옆모습인가(위에서 내려다보지 않는가)
- [ ] 빛이 왼쪽 위에서 오는가
- [ ] 색이 §3의 범위 안인가. 순검정 · 형광색이 없는가
- [ ] 그림 안에 글자 · 로고가 없는가
- [ ] (설비 · 캐릭터) 배경이 **실제로 투명**한가. 가장자리에 흰 테가 없는가
- [ ] (캐릭터) 부품이 겹치지 않고 나뉘었는가. 관절 쪽이 넉넉한가
- [ ] 화면 크기로 줄여서 봐도 무엇인지 알아볼 수 있는가

**화풍 전체의 합격선 `[제안]`:** 장면 3장(증류동 · 숙성고 · 비지터 센터) + 설비 3개 + 캐릭터 2명을 뽑아, 위 표를 한 번에 통과하는 비율이 **절반 이상**이면 이 화풍으로 간다. 그보다 낮으면 손이 너무 많이 가는 것이다.

## 10. 시험 그림의 평가

### 10.1 1차 시험 — 3장 (2026-12-07)

| | 잘 된 것 | 고칠 것 |
|---|---|---|
| **증류동 장면** | 질감 · 조명 · 색이 목표(따뜻한 고급)에 맞다. 시점이 거의 정면이다. 걸을 바닥 띠가 분명하다 | ① 증류기 3대 · 통 · 선반이 건물에 그려져 있다 → 빈 방과 설비를 따로 뽑아야 한다 ② 2층 난간이 앞 층으로 나뉘어 있지 않다 ③ 가로 1,672px라 작다 ④ 증류동 2층에 통이 있다 — 숙성고는 다른 건물이므로(오너 2026-12-07) 증류동에서 통을 뺀다 |
| **직원 부품** | **투명 배경으로 한 번에 나왔다.** 부품 10개가 겹치지 않고 깨끗하다. 질감이 장면과 맞는다 | ① 부품끼리 크기 비율이 맞지 않는다(코드에서 배율로 맞춤) ② 머리는 완전한 옆모습인데 몸통은 살짝 돌아가 있다 — 화면 크기에서는 눈에 띄지 않는다 ③ 좌우 팔다리가 같아 반은 필요 없다 ④ 손이 주먹뿐이라 물건을 들 수 없다 |
| **동아시아계 머리** (§8.2 (가)) | 투명 배경 · 완전한 옆모습 · 옷깃까지 요청대로 나왔다. **영미권 직원의 몸에 그대로 맞았다.** 피부색이 팔과 거의 같다(뺨 `#D7863F` · 아래팔 `#E78A41`). 얼굴에 과장이 없다 | ① 원본 크기가 첫 머리와 달라 배율 · 관절을 다시 맞췄다(관절 (0.42, 0.885), 크기는 눈으로 맞춤) ② 목이 첫 머리보다 길다 — 화면 크기에서는 눈에 띄지 않는다 ③ 첫 머리보다 사실적으로 그려졌다 — 여러 개가 쌓이면 그림체 차이로 보일 수 있다 `[추정]` |

- **시험판의 결론:** 그림을 그대로 써서 코드 약 80줄로 걷는 모습이 자연스럽게 나왔다. 부품 방식은 된다. **머리만 바꾸는 방식도 된다**(1개로 확인)
- **아직 모르는 것:** 머리를 8개까지 늘려도 크기 · 그림체가 유지되는가(1개만 시험했다) · 여성 몸 한 벌이 남성 한 벌과 맞는가 · 숙성고 · 비지터 센터 장면이 증류동과 맞는가

### 10.2 2차 시험 — 6장 (2026-12-07, §8.2 · §8.3의 프롬프트로 뽑음)

시험판에 그대로 얹어 확인했다 — 빈 방 위에 부품으로 조립한 증류기(36조합), 숙성고 벽에 격자로 쌓은 통, 머리 3종.

| 그림 | 결과 | 잘 된 것 | 고칠 것 |
|---|---|---|---|
| 증류동 빈 방(1-가 수정) | **통과** | 건물이 처음 장면과 같다(지붕 · 창 · 램프 자리 그대로). 지운 자리에 얼룩이 없다. 설비를 얹으면 자연스럽다 | 1층 천장이 낮다(약 320px). 톨 본체 + 보일 볼 + 상향 라인 암은 배율 0.5에서도 385px라 2층 바닥을 뚫는다 → §8.4 A |
| 증류기 한 대(2-가) | **통과** | 투명 배경 · 물건만 · 목이 백조 목처럼 굽은 모양이 좋다. 부품의 기준 그림으로 쓸 수 있다 | — |
| 증류기 부품 9개(2-나) | **쓸 수 있으나 보완** | 9개가 떨어져 같은 배율로 나왔다. 이음 크기가 거의 같다(라인 암 56 · 쉘 56 · 웜 57 · 보일 볼 70 · 스탠다드 목 77 · 톨 목 68px). **코드로 36조합이 모두 조립된다** | ① 굽은 목이 없어 라인 암이 목 끝에서 T자로 나간다 — 한 대 그림보다 밋밋하다 ② 보일 볼이 본체와 목 사이가 아니라 목 위에만 얹힌다 ③ 숏 본체의 목 끝이 넓다(139px) ④ 응축기로 내려가는 관은 코드가 그렸다 → §8.4 B |
| 숙성고 건물(3) | **화풍 통과 · 치수 미달** | 증류동과 한 증류소로 보인다. 안이 비어 있다 | ① 뒷벽 높이 276px — 사람 키 165px(통 지름 61px)에서 **4단 × 19열 = 76통**뿐이다(소규모 90통에 못 미침). 150통은 사람 키를 124px로 줄여야 들어간다(6단 × 26열) ② 문과 창이 뒷벽에 있어 통에 가려진다 → §8.4 C |
| 통(4) | **통과** | 투명 배경 · 글자 없음 · 격자로 쌓아도 보기 좋다 | 마구리가 정원이 아니다(606 × 638, 살짝 기울어짐) — 61px에서는 눈에 띄지 않는다. 장면보다 붓 자국이 적고 매끈하다 |
| 동아시아계 여성 머리 | **통과** | 같은 몸에 맞는다. 피부색이 맞는다 | 몸은 남성 한 벌을 임시로 썼다. 첫 머리보다 사실적이다 |

- **화풍 합격선(§9 — 절반 이상)을 넘었다.** 6장 가운데 4장이 그대로 통과했고, 나머지 2장의 문제는 화풍이 아니라 **치수 · 구조**다. 프롬프트에 치수를 더 분명히 적으면 된다
- **새로 보인 위험 — 그림체가 조금씩 사실적으로 흐른다.** 처음 장면은 붓 자국이 굵은데, 나중에 뽑은 통 · 머리는 매끈하고 사진에 가깝다. 수가 늘면 차이가 눈에 띌 수 있다 `[추정]` → 모든 프롬프트에 처음 장면을 첨부하고, 「붓 자국이 굵게 보일 것」을 꼬리말에서 강조한다
- **화면 설계에 넘길 사실:** 숙성고는 한 화면에 통 150개가 한계에 가깝다(증축하면 넘친다) → 옆으로 밀어 보기나 건물 추가가 필요하다 `[5단계에서 정함]`

### 10.3 3차 시험 — 보완 3장 (2026-12-07, §8.4 A · B · C로 뽑음)

| 그림 | 결과 | 잘 된 것 | 고칠 것 |
|---|---|---|---|
| A. 두 층 높이 증류실 | **통과** | 왼쪽 2/3가 지붕 들보까지 트였고 오른쪽 1/3의 2층은 그대로다. 건물 · 화풍이 유지됐다. **톨 본체 + 보일 볼 + 상향 라인 암(가장 큰 조합)이 배율 0.6에서도 들어간다** | 긴 줄에 낮게 매달린 램프 2개가 증류기 자리와 겹친다(라인 암 · 내림 관 뒤로 숨는다) → 램프를 건물에서 떼어 앞 층으로 두거나, 높게 단 그림으로 고친다 |
| B. 굽은 라인 암 3 + 보일 볼 본체 3 | **통과** | 6개가 떨어져 나왔다. 라인 암의 양 끝 이음이 아래를 보고, 목 위에 얹으면 **증류기 한 대 그림처럼 백조 목 모양**이 된다. 보일 볼이 본체와 목 사이에 있다. 목 끝 크기가 셋 다 같다(72 ~ 74px, 라인 암 이음 63 ~ 68px) | ① 1차 부품보다 7% 크게 나왔다 — 받침돌 폭으로 배율을 맞췄다(× 0.935) ② 라인 암 셋의 오른쪽 끝 높이가 거의 같다(하향 · 수평 · 상향의 차이가 가운데 모양에만 있다) — 보기에는 구분된다 ③ 보일 볼 없는 숏 본체(1차)의 넓은 목 끝(139px)은 그대로다 → 숏 본체 1장만 다시 뽑는다 |
| C. 높은 숙성고 | **통과** | 뒷벽이 276 → 약 400px로 높아졌고 문 · 창이 뒷벽에서 사라졌다(문은 왼쪽 끝벽). **사람 키 165px에서 5단 × 22열 = 110통, 145px에서 6단 × 25열 = 150통**이 들어간다 | 표준 150통을 한 화면에 담으려면 사람 키를 145px 안팎으로 잡아야 한다. 증축분은 한 화면을 넘는다 |

- **「화풍 확정 시험」(§11의 1 ~ 3-3)은 여성 한 벌 · 머리 채우기(3-2)만 남았다.** 장면 2 · 설비 · 통 · 머리 3종이 한 게임처럼 보인다
- **수정(편집) 프롬프트가 잘 듣는다** — 3장 모두 「한 가지만 바꿔라」로 한 번에 통과했다. 새로 뽑는 것보다 기존 그림을 고치는 쪽이 일관성이 높다
- **조립 규칙(시험판 코드):** 본체 바닥을 바닥선에 → 라인 암의 왼쪽 이음을 목 끝에 → 오른쪽 이음 아래에 응축기 → 그 사이는 곧은 관을 세워 늘인다. 조합 36가지가 그림 11장(본체 3 + 보일 볼 본체 3 + 라인 암 3 + 응축기 2)과 곧은 관 토막 하나로 나온다
- **사람 키의 기준 `[제안]`:** 두 장면을 같은 크기로 보려면 145 ~ 165px(화면 폭 1,672px 기준)에서 고른다. 145px이면 숙성고 150통이 한 화면에 들어간다

### 10.4 4차 시험 — 남은 보완 3장 (2026-12-07, §8.5 D · E-가 · F로 뽑음)

| 그림 | 결과 | 잘 된 것 | 고칠 것 |
|---|---|---|---|
| D. 숏 본체(보일 볼 없음) | **통과** | 짧은 목과 이음이 생겼다. 이음 폭이 받침돌 기준으로 83px(스탠다드 77 · 톨 68 · 라인 암 64) — 라인 암이 자연스럽게 얹힌다 | 따로 한 장으로 뽑아 원본이 크다(받침돌 폭으로 × 0.344 줄여 맞춤). 붓 자국이 다른 부품보다 조금 매끈하다 |
| E-가. 램프를 높게 | **통과** | 낮은 램프 2개가 지붕 들보 아래로 올라갔고 줄이 있던 자리에 얼룩이 없다. 건물의 다른 곳은 그대로다. **증류기 36조합 어느 것과도 겹치지 않는다** | — (E-나는 쓰지 않았다) |
| F. 여성 한 벌 | **통과** | 부품 10개가 남성 한 벌과 **같은 자리 · 거의 같은 높이**로 나왔다(높이 차 0 ~ 12px, 폭만 8 ~ 10% 좁다). §6.2의 배율 · 관절 값을 **고치지 않고 그대로** 걸었다. 머리가 첨부한 머리와 같은 사람으로 나왔다. 손이 펴져 있다 | 머리 원본이 남성 머리보다 12px 높다 — 배율 0.54로 맞췄다 |

- **「화풍 확정 시험」(§11의 1 ~ 3-4)이 끝났다.** 남은 것은 묶음마다 머리를 채우는 일(양산)뿐이다
- 지금 있는 것: 장면 2(증류실 · 숙성고) · 증류기 부품 11 + 곧은 관 · 통 1 · 몸 2벌(남 · 여) · 머리 4(영미권 남, 동아시아계 남 · 여 2종)
  - `[VIS 2026-12-22 — 그림으로 확인]` 이 줄의 「머리 4」와 §11 3-5의 「남은 머리 5(영미권 3 · 동아시아계 2)」는 맞지 않는다(8 − 4 = 4). 여성 한 벌(F)에 딸려 나온 머리가 이미 통과한 여성 머리와 같은 사람이라 두 번 센 것이다. 서로 다른 머리는 **3개**(영미권 남 · 동아시아계 남 · 동아시아계 여)이고 남은 것은 5개다. 머리 3개를 나란히 보면 영미권 남은 붓 자국이 굵고 동아시아계 둘은 더 매끈하다 — §10.2가 적은 「사실적으로 흐르는」 차이가 머리에서 실제로 보인다. 화면 크기(키 165px)에서는 눈에 띄지 않는다
- 15장 가운데 다시 뽑은 것은 치수 · 구조 때문인 4장(1층 천장 · 라인 암 · 숙성고 높이 · 숏 본체)이고, **화풍 때문에 버린 그림은 없다**

## 11. 만들 것과 순서

| 순서 | 만들 것 | 수량 | 확인하는 것 |
|---|---|---|---|
| 1 | ~~증류동 빈 방 + 증류기(한 대 · 부품 9개)~~ | 1 + 10 | **통과**(§10.2) — 설비를 따로 뽑아 얹어도 어울린다. 보완: §8.4 A · B |
| 2 | ~~숙성고 건물(별도) 빈 방 + 통 1종~~ | 1 + 1 | **화풍 통과 · 치수 미달**(§10.2) — 높이를 키워 다시 뽑는다: §8.4 C |
| 3 | ~~두 번째 캐릭터 — 동아시아계 머리(§8.2)~~ | 머리 1 | **통과**(2026-12-07, §10) |
| 3-2 | ~~여성 한 벌(§8.5 F)~~ | 몸 1벌 | **통과**(§10.4) — 남성 한 벌의 배율 · 관절 값 그대로 |
| 3-3 | ~~2차 보완 3건(§8.4 A · B · C)~~ | 3 | **통과**(§10.3) |
| 3-4 | ~~숏 본체(보일 볼 없음) 다시 · 증류실 램프를 높게~~ | 2 | **통과**(§10.4) |
| 3-5 | 묶음마다 머리 채우기(영미권 3 · 동아시아계 2 — §8.2 (가)) | 머리 5 | 수가 늘어도 그림체가 유지되는가 |
| 4 | 비지터 센터 · 병입실 | 2 | 장면 4장이 한 게임처럼 보이는가 |
| 5 | 병 3 · 마개 · 라벨 3 · 상자(판화풍) | 약 10 | 라벨 색 6종은 코드로 칠한다 |
| 6 | 통 9종, 증류기 나머지 부품, 고비 장면 4장 | — | 화풍 확정 뒤 |

1~3-2까지가 「화풍 확정 시험」이다(§9 합격선) → 통과했고, 오너가 화풍 방향을 정했다(결정 #478). 4번부터는 5단계(#458)의 일이다.

## 12. 리스크 · 미결

1. **일관성은 아직 1명 · 1장면으로만 확인했다.** 수십 장으로 늘면 흔들릴 수 있다 → 순서 1~3에서 판정한다
2. **해상도.** 생성 그림이 작다. 확대하면 붓 자국이 뭉개질 수 있다 `[확인 불가 — 조사로는 닫히지 않는다. 그림으로 시험해야 한다, vis-research.md 4.3절]`
3. **정보 화면과 충돌.** 붓 질감 위에는 글자가 읽히지 않는다. 표 · 숫자는 반드시 크림 종이 패널 위에 둔다
4. **AI 생성 아트의 평판 · 공개 의무.** 화풍과 상관없이 남는다(P-REV-8). 공개 의무는 확인했다 — Steam 콘텐츠 설문에 「미리 만든 AI 콘텐츠」로 적는다. 평판 · 한국 등급분류의 실제 적용은 `[확인 불가]`([vis-research.md](vis-research.md) 1 · 2절)
5. **범위.** 캐릭터 동작 · 인원 · 선택 후보가 늘어나기 쉽다. §6.3 · §6.4의 「처음 범위」를 넘기려면 오너가 정한다
6. **시점.** 아트는 5단계(#458)다. 그 전에 그림을 많이 만들어 두면 화면 설계가 바뀔 때 버려진다 → 5단계 전에는 §11의 1~3-2번(화풍 확정 시험)까지만 한다

**오너가 정할 것**
- ~~이 방향으로 #31을 대체할지~~ → **정했다**(2026-12-07, 결정 #478 — 바꾼다 · 도트로 되돌릴 수 있게)
- ~~유지할지 되돌릴지를 다시 보는 시점~~ → **정했다**(2026-12-07, 「권장안대로」 — 5단계 초입의 「한 화면 시험」, §13.3)
- ~~외형 묶음을 누가 고르나~~ → **정했다**(2026-12-07, 결정 #479 — 국가별 기본 · 판 시작 때 바꿀 수 있다, §6.4)
- 캐릭터가 게임 수치(직원 수 등)를 정확히 보여 줘야 하는지, 분위기 장식인지 → `[제안 P-VIS-5]`(§6.5 — 권장: 장식이되 있다 · 없다는 맞춘다)
- 건물 사이를 옮겨 보는 방법 → `[제안 P-VIS-2]`(§4.1) · ~~기준 해상도와 확대~~ → **정했다**([결정 #552], §5.1 — 시험용 기준) · 화면 색 → `[제안 P-VIS-4]`(§3.1)

---

## 13. 도트로 되돌릴 수 있게 `[조건 #478 · 방법은 제안]`

오너는 #31을 이 화풍으로 바꾸면서 조건을 달았다 — **「해보고 별로면 도트로 돌릴 수 있게」**. 이 절은 그 조건을 지키는 방법이다.

### 13.1 되돌려도 남는 것 · 버려지는 것

| | 내용 |
|---|---|
| **남는다**(화풍과 상관없는 구조) | 옆모습 단면도 · 건물을 따로 그리기 · 6개 층(§4) · 증류기 조립식 36조합(#417) · 통 격자 · 외형 묶음(§6.4) · 에셋 이름과 자리(§5) · 「멈춘 그림 + 움직임은 코드」(§7) |
| **버려진다** | 그림 전부(다시 그린다) · 팔레트(§3) · 프롬프트(§8) · 붓 질감을 전제로 한 규칙(§2) |
| **다시 봐야 한다** `[추정]` | 캐릭터 관절 회전(§6.2). 도트는 부품을 돌리면 격자가 깨져 뭉개진다 → 도트로 가면 걷기를 프레임 그림으로 다시 만들어야 할 수 있다. **기준 해상도 · 늘이기 방식(§5.1)** — 도트는 낮은 기준 해상도 · `viewport` · 정수 배율을 쓴다(Godot 공식 문서) → 화면 크기 설정을 다시 잡는다 |

### 13.2 지킬 것 `[제안]`

1. **그림은 갈아 끼우는 층이다.** 게임 코드는 그림의 이름 · 크기 · 기준점만 안다. 화풍에 묶인 값(색 · 붓 자국 · 비율)을 코드에 적지 않는다 — 에셋 표에서 읽는다
2. **자리와 기준점을 화풍과 따로 고정한다.** 증류기 부품이 맞물리는 점, 통 격자 칸, 캐릭터 발 위치는 화풍이 바뀌어도 같다. 그림 묶음(폴더) 하나를 바꾸면 화풍이 바뀌게 한다
3. **#31 행과 PRD의 도트 문구는 지우지 않는다.** 대체 표시만 한다(되돌릴 때 그대로 살린다)
4. **판단 지점 전에는 그림을 많이 만들지 않는다**(§12의 6번과 같다)

### 13.3 판단 지점 `[결정 #478의 일부 — 2026-12-07 「권장안대로」]`

- **5단계(Godot 이식 · 아트, #458) 초입에 「한 화면 시험」을 한다** — 증류동 한 장면 + 직원 2명 + 정보 패널(숫자 · 표)을 실제 게임 화면에 올린다. 오너가 보고 유지 · 되돌림을 정한다
- 이 시험 전에 만드는 그림은 지금까지의 시험 15장 수준에 묶는다. 이 시험 뒤에 되돌리면 그때까지 만든 그림이 모두 버려진다

### 13.4 솔직한 한계

- **되돌리기는 공짜가 아니다.** 구조는 남지만 그림은 전부 다시 만든다
- **도트 쪽이 더 쉽다는 근거는 없다.** 범용 이미지 생성은 격자가 맞는 도트 · 프레임 애니메이션 · 많은 장수의 일관성이 약하다(P-REV-6 `[추정]`). 이 세션에서 도트는 한 장도 시험하지 않았다 — 되돌릴 때는 도트도 같은 방식(시험 몇 장 → 판정)으로 먼저 확인해야 한다 `[확인 필요]`
- 지금 유화 그림을 줄여서 도트로 바꾸는 길은 품질을 장담할 수 없다 `[확인 필요]`
