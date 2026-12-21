# 7팀 해커톤 · 쉼표 × 쉼표 비즈

[3조 2교대 근무표와 근로자 앱 연동 계획](docs/roster-link.md) · 로컬 실행 후 `#roster`와 `#my-roster`로 확인하세요.

[월별 비교와 근무 조정 점검표](docs/monthly.md) · [입항·근무 시간표](https://ionholic.github.io/team7-hackathon/#schedule) · [작업 강도 근거](https://ionholic.github.io/team7-hackathon/#intensity) · [교체 요청 검토](https://ionholic.github.io/team7-hackathon/#inbox)

[**발표 화면 바로 열기**](https://ionholic.github.io/team7-hackathon/#stage) · [관리자 시뮬레이션](https://ionholic.github.io/team7-hackathon/#port) · [근로자 쉼표](https://ionholic.github.io/team7-hackathon/#me) · [가상 데이터](https://ionholic.github.io/team7-hackathon/#data)

[**월간 대시보드**](https://ionholic.github.io/team7-hackathon/) · [**역할 전환 시연**](https://ionholic.github.io/team7-hackathon/#demo) · [시연 자료](docs/demo.md) · [자료 바로 편집](https://github.com/ionholic/team7-hackathon/edit/main/docs/demo.md) · [전체 파일 편집기](https://github.dev/ionholic/team7-hackathon)

광양항 야간 검수 현장 관리자가 월간 피로와 휴게 누락을 비교해 다음 근무를 편성합니다. 5개 조 50명은 모두 가상 인물입니다. 시연에서 변경한 내용은 사용한 브라우저에만 저장됩니다.

**입항 지연 시연**은 [발표 화면](https://ionholic.github.io/team7-hackathon/#stage)에서 처음부터 → 강풍·재확인 → 입항 90분 지연 → 휴게 공백 → 휴게 지원 요청 → 지원자 배정 순으로 진행합니다.

**기록 정정 리허설**은 [연결 시연](https://ionholic.github.io/team7-hackathon/#demo)을 엽니다. 일정 등록 → 내 배정 확인과 정정 요청 → 관리자 승인 → 5월 휴게 배정을 한 탭에서 이어 가세요. 오른쪽 위 **처음부터**로 반복할 수 있습니다.

[![입항 지연에 따른 근무·수면 계획 예시](apps/biz/public/preview.png)](https://ionholic.github.io/team7-hackathon/#stage)

| 함께 작업할 자료 | 열람 | 편집 |
| --- | --- | --- |
| 가상 데이터와 계산 근거 | [설계와 시연 방법](docs/data.md) | [수정하기](https://github.com/ionholic/team7-hackathon/edit/main/docs/data.md) |
| 시연 순서와 발표 문구 | [시연 자료](docs/demo.md) | [수정하기](https://github.com/ionholic/team7-hackathon/edit/main/docs/demo.md) |
| 기능 설명과 데이터 기준 | [앱 안내](apps/biz/README.md) | [수정하기](https://github.com/ionholic/team7-hackathon/edit/main/apps/biz/README.md) |
| 앱 소스와 테스트 | [소스](apps/biz) | [브라우저에서 열기](https://github.dev/ionholic/team7-hackathon) |
| 의견과 오류 신고 | [목록](https://github.com/ionholic/team7-hackathon/issues) | [새 의견](https://github.com/ionholic/team7-hackathon/issues/new) |

## 브라우저에서 함께 편집하기

시연과 열람은 로그인 없이 가능합니다. 편집은 본인의 GitHub 계정을 사용합니다.

1. 위 표에서 **수정하기**를 엽니다. **Fork this repository**가 보이면 내 계정에 작업용 복사본을 만듭니다.
2. 내용을 편집하고 **Preview**에서 확인합니다. **Commit changes** 또는 **Propose changes**에서 변경 이유를 적습니다.
3. **Create pull request**로 원본의 `main`에 반영을 요청합니다. 팀에서 검토하고 병합하면 자료가 갱신됩니다. 앱 코드가 바뀌면 [테스트와 Pages 배포](https://github.com/ionholic/team7-hackathon/actions/workflows/pages.yml)가 자동으로 실행됩니다.

이 저장소의 파일과 변경 이력, 이슈는 공개됩니다. 실제 근무표, 개인별 수면·검사·피로 자료, API 키를 올리지 마세요.

## Claude Code와 로컬 개발

[Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/), Node.js 22.13 이상을 준비합니다. [Claude Code](https://code.claude.com/docs/en/quickstart)는 각자 계정으로 실행합니다. [공통 작업 지침](CLAUDE.md)을 확인하세요.

처음 작업할 때 쓰기 권한이 없는 팀원은 아래 명령으로 자신의 포크를 복제합니다. 이미 권한이 있는 팀원은 두 번째 줄을 `gh repo clone ionholic/team7-hackathon`으로 바꿉니다.

```sh
gh auth login
gh repo fork ionholic/team7-hackathon --clone
cd team7-hackathon
git switch -c my-name/demo
claude
```

저장소 루트에서 앱을 실행합니다.

```sh
cd apps/biz
npm ci
npm run dev
```

수정 후 `npm test`와 `npm run build`를 실행합니다. 변경한 파일을 확인하고 필요한 파일만 커밋합니다. 포크에서 처음 올릴 때는 `origin`이 본인 계정인지 `git remote -v`로 확인합니다.

```sh
git push -u origin HEAD
gh pr create --repo ionholic/team7-hackathon --base main --web
```
