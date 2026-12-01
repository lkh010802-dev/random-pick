# Random Pick

친구들과 발로란트를 플레이할 때, 각자 보유한 요원과 팀 구성을 고려해 요원을 무작위로 배정하는 웹·Discord 프로젝트입니다.

## 로컬 개발 환경

Windows PowerShell에서 저장소 루트를 열고 다음을 실행합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe --version
```

실제 연동 값을 설정할 때 `.env.example`을 `.env`로 복사합니다. 초기 가상환경은 Python 3.14.4에서 확인했습니다. 지원 Python 버전과 패키지 버전은 의존성 도입 시 검증합니다.

## 추천 세션 실행

방장 화면을 빌드하려면 `frontend/`에서 `npm ci`와 `npm run build`를 실행합니다. 그런 다음 저장소 루트에서 아래 명령으로 서버를 실행하면 `http://127.0.0.1:8000/`에서 방장 화면을 열 수 있습니다. 화면을 다시 빌드한 경우 브라우저를 새로고침합니다.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.api:app
```

로컬 서버의 `/docs`에서 `POST /api/sessions`에 참가자 이름, 요원 ID 목록, 맵 이름과 선택한 고정 픽을 입력한다. 보유 요원을 모르는 참가자는 목록을 비워 둘 수 있다. `GET /api/agents`에서 요원 ID를 확인한다.

생성 응답의 `result_path`가 공유할 읽기 전용 결과 경로입니다. React 빌드가 있으면 방장 화면과 같은 맵 배경과 요원 일러스트를 표시하며, 보는 사람은 로그인 없이 **결과 새로고침**으로 최신 조합을 불러올 수 있습니다. 다른 사람에게 공유하려면 외부에서 접근 가능한 서버 주소가 필요합니다.

방장은 생성 응답의 `host_token`을 보관한다. `PUT /api/sessions/{id}`에 Bearer 토큰을 붙이면 같은 링크의 결과를 다시 뽑는다. 요청 본문을 생략하면 기존 설정을 사용하고, 설정 전체를 보내면 설정을 갱신한다.

## 웹 베타 배포 준비

1. `frontend/`에서 `npm ci`와 `npm run build`를 실행하고, 저장소 루트에서 Python 의존성을 설치합니다.
2. 쓰기 가능한 영구 디스크를 연결하고 `RANDOM_PICK_DB_PATH`를 그 안의 SQLite 파일 절대 경로로 설정합니다. 기본 경로는 `data/random-pick.sqlite3`입니다.
3. 호스팅이 지정한 포트로 `python -m uvicorn backend.api:app --host 0.0.0.0 --port <포트>`를 실행합니다. FastAPI가 React 빌드와 API를 같은 주소에서 제공합니다.
4. HTTPS 주소에서 추천을 생성하고 별도 브라우저에서 공유 링크를 엽니다. 이후 서버를 재시작하고 같은 링크가 열리는지 확인합니다.

| 경로 | 용도 |
| --- | --- |
| `frontend/` | React + Vite 웹 인터페이스 |
| `backend/` | FastAPI, 추천 로직, SQLite, 웹 인증 |
| `discord_bot/` | discord.py 명령어 및 음성 채널 연동 |
| `data/` | 직접 관리할 요원·맵·가중치 데이터 |
| `tests/` | 추천 로직과 연동 검증 |
| `docs/` | 기획, 구현 계획, 개발 기록 |

- [기획 및 개발 계획](docs/plan.md)
- [개발 기록](docs/development-log.md)

맵 이미지와 발로란트 마크는 [Riot Games 공식 맵 페이지](https://playvalorant.com/ko-kr/maps/), 요원 이미지는 [공식 요원 페이지](https://playvalorant.com/ko-kr/agents/)에서 가져왔습니다.
역할군 아이콘은 [OP.GG 발로란트 통계](https://op.gg/ko/valorant/statistics)에서 가져왔습니다.
결과 연출의 투명 요원 일러스트는 [VALORANT API](https://valorant-api.com/)에서 가져왔습니다.
