# 개발 안내

## 로컬 실행

Node.js 24와 pnpm 11을 사용합니다. nvm을 쓰는 경우 저장소 루트에서 아래 명령을 실행합니다.

```bash
nvm install
nvm use
corepack enable
pnpm install
cp -n .env.example .env.local
pnpm dev
```

브라우저에서 `http://localhost:3000`을 엽니다. 화면만 살펴볼 때는 Supabase 설정을 비워 두어도 됩니다.
GitHub 로그인과 기록 기능을 쓰려면 아래 설정을 마칩니다.

## Supabase와 GitHub 로그인

1. Supabase 프로젝트를 만듭니다. SQL Editor나 Supabase CLI에서 [마이그레이션](../supabase/migrations)을 파일명 순서대로 적용합니다.
2. GitHub에서 OAuth App을 만들고 Supabase가 안내하는 콜백 주소(`https://<project-ref>.supabase.co/auth/v1/callback`)를 등록합니다.
3. Supabase의 Authentication → Providers에서 GitHub를 켜고 OAuth App의 Client ID와 Client Secret을 입력합니다.
4. Supabase의 URL Configuration에서 Site URL을 웹 주소로 설정합니다. 로컬에서 로그인하려면 Redirect URLs에 `http://localhost:3000/auth/callback**`를 추가합니다. 배포 환경에서는 해당 웹 주소의 `/auth/callback**`도 등록합니다.
5. Supabase의 Connect 화면에서 프로젝트 URL과 Publishable Key를 복사해 [환경변수 예시](../.env.example)와 같은 이름으로 `.env.local`에 넣습니다.

`NEXT_PUBLIC_SITE_URL`의 로컬 기본값은 `http://localhost:3000`입니다. 관리자 키와 OAuth Client Secret은 `NEXT_PUBLIC_*`에 넣지 않습니다.

로컬 DB만 필요하면 Docker를 켠 뒤 `npx supabase start`를 실행합니다. DB 버전은 [Supabase 설정](../supabase/config.toml)에서 확인할 수 있습니다.

## 테스트

```bash
pnpm test
pnpm check
```

`pnpm check`는 린트, 타입 검사, 빌드를 차례로 실행합니다. DB 권한과 집계 동작은 [SQL 테스트](../supabase/tests)에서 확인합니다.
마이그레이션을 적용한 개발용 Supabase의 SQL Editor에서 필요한 파일을 실행합니다. 테스트 데이터는 실행이 끝나면 롤백됩니다.

브라우저에서 사진 압축을 확인하려면 `node tests/photo-compression-server.mjs`를 실행한 뒤 `http://127.0.0.1:3913`을 엽니다.

## 배포와 릴리스

별도 웹 환경을 만들려면 Vercel에 저장소를 연결한 뒤 배포 환경에 맞는 환경변수를 등록합니다.
첫 배포 후 웹 주소를 Supabase의 Site URL과 Redirect URLs에 반영합니다. Vercel 함수 리전은 Supabase와 같은 지역으로 맞춥니다.
이 프로젝트의 운영 연결과 마이그레이션 적용 순서는 [배포 인수인계](DEPLOYMENT_HANDOFF.md)에서 확인합니다.

웹과 확장의 변경 사항은 [릴리스 노트](../src/lib/release-notes.ts)의 맨 앞에 추가합니다. 웹은 배포 날짜를 기록합니다.
새 확장 항목의 버전은 manifest에서 읽으므로 `version`을 비워 두고, 이전 확장 항목에는 해당 버전을 적습니다.
ZIP 생성과 배포 절차는 [확장 개발과 릴리스](../extension/README.md#개발과-릴리스)를 참고합니다.
