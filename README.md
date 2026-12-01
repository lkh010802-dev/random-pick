# Random Pick

친구들과 발로란트를 플레이할 때, 각자 보유한 요원과 팀 구성을 고려해 요원을 무작위로 배정하는 웹·Discord 프로젝트입니다.

## 로컬 개발 환경

Windows PowerShell에서 저장소 루트를 열고 다음을 실행합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe --version
```

실제 연동 값을 설정할 때 `.env.example`을 `.env`로 복사합니다. 초기 가상환경은 Python 3.14.4에서 확인했습니다. 지원 Python 버전과 패키지 버전은 의존성 도입 시 검증합니다.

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
