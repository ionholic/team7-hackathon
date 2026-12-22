# 7팀 해커톤 · 쉼표 × 쉼표 비즈

같은 야간조라도 재확인 작업이 늘거나 배가 늦으면 검수 강도와 퇴근 시각이 달라집니다. **쉼표**에서 검수원은 실제 작업과 본인이 기록한 수면·피로를 함께 돌아보고 다음 잠을 계획합니다. **쉼표 비즈**에서 관리자는 동의 집단의 피로 변화와 개인별 업무 배정을 비교해 다음 근무를 조정합니다.

광양항 제품부두를 배경으로 만든 2026년 가상 사례입니다. [선박과 날씨](docs/port-board.md)는 별도로 KIT 공개 일정, 기상청 광양시 관측과 Open-Meteo 예보를 사용합니다. 입항 변동 비교는 제품부두의 과거 야간 입항 시각을 가져옵니다. 선박 배정, 검수원 50명, 현장 기록, 설문 수치는 시연용입니다.

## [근무 시뮬레이터 바로 열기](https://ionholic.github.io/team7-hackathon/simulator.html)

로그인 없이 휴대폰이나 PC에서 실행됩니다. **관리자 · 집단**에서 ‘2시간 연장’과 ‘동료에게 인계’를 눌러 보세요. ‘기준으로 설정’을 누르고 날씨나 시간 막대를 바꾸면 두 조건의 점수 차이가 나옵니다.

**근로자 · 개인**은 선택한 근무에서 수면 시간과 자가 점검을 바꿔 보는 가상 사례입니다. 관리자로 돌아가면 개인 입력이 사라지고 기존 집단 비교가 복원됩니다. 50명의 가상 설문과 저장된 기상 자료로 추정하며, 배정이나 실제 근무표는 바뀌지 않습니다. 빌드 후에는 `apps/biz/dist/simulator.html` 한 파일로도 열 수 있습니다.

## 선적이 끝난 뒤에는 누가 회신을 맡을까요?

[관리자 4월 4일](https://ionholic.github.io/team7-hackathon/#flow?night=4) · [같은 날 검수원](https://swimpyo-team7-mvp.vercel.app/#worker?night=4) · [양하 뒤 별도 의뢰](https://ionholic.github.io/team7-hackathon/#flow?night=6) · [근거와 가정](docs/flow.md)

02:47 출항 뒤 03:06 표식 문의가 들어옵니다. 당직자 인수가 확인되면 퇴근이 06:21에서 06:00으로 바뀝니다. 요청만 보내거나 보조원만 가능하면 원담당의 일이 남습니다. 통합 영상 03:52부터 입항 전 준비, 서류 인계와 장치장 대조를 볼 수 있습니다.

## 입항 시각과 대기가 매일 다르면 어떻게 될까요?

[61일 야간 근무 비교](https://ionholic.github.io/team7-hackathon/#flow?night=10) · [같은 날 검수원 화면](https://swimpyo-team7-mvp.vercel.app/#worker?night=10) · [엑셀 받기](https://ionholic.github.io/team7-hackathon/night-shifts.xlsx) · [표본과 계산 기준](docs/flow.md)

4월 10일에는 무전을 넘겨 보고, 4월 13일에는 중복 검수를 분담해 보세요. 4월 7일은 두 척이 6분 차로 입항해도 작업 뒤 여유가 남습니다. 실제 휴게 이행 여부는 별도로 확인해야 합니다.

## 기획서와 시연 영상

[19쪽 기획서](https://swimpyo-team7-mvp.vercel.app/reader.html) · [PDF](https://swimpyo-team7-mvp.vercel.app/reader.pdf) · [발표 자료](https://swimpyo-team7-mvp.vercel.app/pitch.html) · [70초 영상](https://ionholic.github.io/team7-hackathon/videos/) · [5분 13초 통합 시연](https://ionholic.github.io/team7-hackathon/videos/#full)

영상 목록에서 검수원, 관리자, 선박과 기상, 질의응답을 따로 볼 수 있습니다. 모든 영상에 한국어 해설과 자막이 있고 대사를 선택하면 해당 장면으로 이동합니다. 입항 변동을 적용한 61일과 개인 일지, 월간 편성 연습은 각각 다른 표본입니다.

## 공개 시연

[쉼표 · 내 근무](https://swimpyo-team7-mvp.vercel.app/#worker) · [주간 비교](https://swimpyo-team7-mvp.vercel.app/#worker/weekly) · [쉼표 비즈 · 대시보드](https://ionholic.github.io/team7-hackathon/) · [날씨와 작업](https://ionholic.github.io/team7-hackathon/#stage) · [5월 편성안 비교](https://ionholic.github.io/team7-hackathon/#compare)

처음에는 맑음으로 열립니다. 다른 사례를 이미 시연했다면 **맑음으로**를 누르세요. **쉼표에서 이 조건 보기**와 **확정 일정으로 쉼표 열기**는 개인 앱을 새 탭에서 엽니다. 링크는 사례와 본인에게 배정된 날짜·시각·강도만 전달합니다.

## 오프라인 통합 시연

1. 아래 절차로 빌드한 뒤 `apps/biz/dist`에서 `index.html`을 `쉼표비즈.html`로 복사하고 `쉼표비즈.html`과 `쉼표.html`을 같은 위치에 둡니다. 파일 이름을 유지합니다.
2. 브라우저에서 `쉼표비즈.html`을 열고 **기상·근무 시연**을 누릅니다. 또는 열린 주소 끝에 `#stage`를 붙입니다. 맑음, 강풍, 비, 안개, 고온, 강풍과 지연이 겹친 날을 비교합니다.
3. **월간 분석**에서 4월의 작업 부담과 전후 피로를 확인합니다. **5월 편성안 비교**를 열어 원안과 개선안을 검토하고 확정합니다.
4. 확정한 뒤 **근로자 배정 보기**에서 본인 배정을 확인합니다. **확정 일정으로 쉼표 열기**를 누르면 옆에 둔 `쉼표.html`이 열립니다. 기상 대표 조건은 **쉼표에서 이 조건 보기**로 이어 볼 수 있습니다.

[선박과 날씨](https://ionholic.github.io/team7-hackathon/#port), [관리자 매뉴얼](https://ionholic.github.io/team7-hackathon/#guide), [야간 교대 실습](https://ionholic.github.io/team7-hackathon/#lab), [근로자 배정 확인](https://ionholic.github.io/team7-hackathon/#me), [기록 정정과 휴게 실습](https://ionholic.github.io/team7-hackathon/#demo), [가상 데이터](https://ionholic.github.io/team7-hackathon/#data)도 열 수 있습니다. 개인 앱의 소스는 `apps/biz/public/쉼표.html`입니다. GitHub Pages와 개인 앱용 Vercel 사이트는 별도로 배포합니다.

## 작업 자료

- [시연 순서와 발표 문구](docs/demo.md)
- [기상·작업 조건, 시간 산식과 데이터 범위](docs/data.md)
- [월간 비교, 근무 편성 및 운영 화면 점검표](docs/monthly.md)
- [앱 기능과 개발자 안내](apps/biz/README.md)
- [팀 협업 지침](CLAUDE.md)

## 로컬 개발

Node.js 22.13 이상에서 저장소 루트 기준으로 실행합니다.

```sh
cd apps/biz
npm ci
npm test
npm run build
```

개발 서버는 같은 위치에서 `npm run dev`로 엽니다. 관리자 산출물은 `apps/biz/dist/index.html`입니다. 오프라인 통합 시연에서는 이를 `쉼표비즈.html`로 이름을 맞추고 별도 개인용 산출물 `쉼표.html`과 같은 폴더에 둡니다.

공개 조회는 HTTP로 제공되는 선박과 날씨 화면에서 이용합니다. 개인용 가상 시연의 배정은 같은 브라우저에서만 공유됩니다. 실제 근무표, 개인 수면·피로 원자료, 인증 정보는 저장소와 시연 화면에 올리지 않습니다.
