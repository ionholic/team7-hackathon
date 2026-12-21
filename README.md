# 7팀 해커톤

항만 검수 교대근무 프로젝트의 비공개 협업 저장소입니다. 팀원이 각자 컴퓨터에서 Claude Code로 작업합니다.

## 쉼표 비즈 현장 관리자 웹 앱

[시연 방법과 데이터 기준](./apps/biz/README.md)을 확인하세요. 가상 검수원 50명의 사례로 월간 통계와 다음 근무 편성을 연결합니다.

Node.js 22.13 이상에서 아래 명령을 사용합니다.

```sh
cd apps/biz
npm ci
npm run dev
```

## 처음 참여할 때

1. 본인 GitHub 계정으로 저장소 초대를 수락한 뒤 [저장소](https://github.com/ionholic/team7-hackathon)가 열리는지 확인합니다.
2. [Git](https://git-scm.com/downloads), [GitHub CLI](https://cli.github.com/), [Claude Code](https://code.claude.com/docs/en/quickstart)를 준비합니다.
3. 터미널에서 아래 명령을 실행합니다. 이미 GitHub에 로그인했다면 첫 줄은 생략합니다. HTTPS를 선택한 경우 Git 인증 질문에도 동의합니다.

```sh
gh auth login
gh repo clone ionholic/team7-hackathon
cd team7-hackathon
claude
```

Claude Code는 각자의 계정으로 로그인합니다. 프로젝트 공통 지침은 [CLAUDE.md](./CLAUDE.md)에 있습니다. Claude Code에서 `/memory`로 불러온 지침을 확인할 수 있습니다.

## 함께 작업할 때

작업마다 최신 `main`에서 새 브랜치를 만듭니다. 아래의 `mina/research`는 자신의 GitHub 아이디와 작업 주제로 바꿉니다.

```sh
git switch main
git pull --ff-only
git switch -c mina/research
claude
```

변경한 파일을 확인하고 필요한 파일만 커밋합니다. 이후 터미널에서 아래 명령으로 작업 브랜치를 올리고 검토를 요청합니다.

```sh
git push -u origin HEAD
gh pr create --base main --web
```

저장소를 찾을 수 없다고 나오면 `gh auth status`로 로그인한 계정이 초대를 수락한 계정과 같은지 확인합니다. 다른 사람의 토큰이나 API 키를 공유할 필요가 없습니다.
