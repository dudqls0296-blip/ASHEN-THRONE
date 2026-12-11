# ASHEN THRONE — Official Site

잿빛 왕좌(ASHEN THRONE) 공식 홈페이지. Unity 6 HDRP 다크 판타지 소울라이크 졸업작품.

- `index.html` 더블클릭으로 바로 열림 (오프라인 OK)
- 웹: https://dudqls0296-blip.github.io/ASHEN-THRONE/

## 기준 디자인

9월에 처음 만든 사이트(게임 로딩 화면과 같은 프리로더, 가운데 ASHEN THRONE 로고, 잿가루·비 파티클, 앤틱 골드, Cinzel / Cormorant Garamond)를 참고하고, **검은 배경 위에 무기가 떠오르는 키 아트** 느낌으로 전체를 통일했습니다. 히어로는 가운데 세로로 선 섀도우팽 위에 로고가 놓이는 타이틀 화면입니다.

- 로딩 화면 팁 문구 순환 (게임 로딩 화면처럼)
- WANDERER: 게임 모델 렌더 초상, 실제 능력치 (체력 200 · 스태미나 100 · 패리 0.25초 · 구르기 0.82초)
- BOSS: 심연의 기사 1막/2막 전환, 보스 체력바 HUD, 12검격 도감(체력 게이지로 해금)
- ARMORY (스튜디오 턴테이블): 처음엔 스튜디오 렌더 이미지(섀도우팽 · 철제 대검 · 심연의 기사 · 방랑 기사)를 보여 주고, 클릭하면 같은 구도의 3D 모델로 바뀌어 자동 회전 · 드래그 회전 · 리셋을 할 수 있음 (`src/studio.js`)
- 히어로: 대각선 섀도우팽 + 오른쪽 로고, 검을 클릭하면 ARMORY에서 3D로 열림
- GAMEPLAY: 실제 트레일러 장면 카드 (패리 · 스태미나 · 보스 AI · 모닥불)
- TRAILER / MEDIA: 공식 트레일러, 스크린샷 · 키 아트 탭
- 3D 유물함: 모델 4종 회전, 방랑 기사 모션 3종, 보스·섀도우팽 2막 각성

수치는 `BossController.cs`, `PlayerController.cs`, `StaminaSystem.cs` 기준.

## 파일

```
index.html
early.css   원래 사이트 스타일 (그대로)
style.css   v4 추가 스타일
fonts.css   Cinzel · Cinzel Decorative · Cormorant Garamond 내장
main.js     원래 사이트 스크립트 (프리로더 · 파티클 · 비 · 리빌 · 미디어 탭 · 라이트박스)
app.js      번들: 보스 페이즈 · 검격 도감 · 트레일러 모달 · 3D 유물함 (src/app.js + src/viewer.js + three.js)
images/hero-city.jpg
assets/img  키 아트(char-*, key-*)와 트레일러 스틸
assets/models  *.glb (웹) / *.glb.js (더블클릭용)
assets/video, assets/trailer-full.mp4
```

다시 번들하려면: `npm i three@0.170.0 esbuild` 후 `npx esbuild src/app.js --bundle --format=iife --minify --outfile=app.js`

데모 링크: `#demoBtn`의 `data-demo-url`에 .zip 주소를 넣으면 버튼이 활성화됩니다.

## 지워도 되는 이전 버전 파일

`world.js`, `app.bundle.js`, `vendor/`, `three-scene.js`, `three-viewer.js`, `assets/models/manifest.json`, `assets/*.png`, `images/gameplay-*.jpg`, `images/knight-character.png`, `videos/`, `assets/tex/`, `assets/fonts/`, `assets/img/ka-*.jpg`, `assets/img/boss-face-ink.jpg`

폰트: SIL Open Font License (`licenses/`)
