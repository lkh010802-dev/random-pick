# 개발 기록

## 2026-12-01 · 초기 환경

- 요청한 `C:\Users\Admin\random-pick`의 상위 폴더가 현재 환경에 없어 Codex 작업공간 아래에 `random-pick`을 만들었다.
- 기본 실행 환경에서 `git ls-remote`가 `getaddrinfo() thread failed to start`로 실패했다. 네트워크 접근 권한으로 재시도한 뒤 빈 GitHub 저장소를 복제하고 `origin`을 확인했다.
- `py --version`은 설치된 Python을 찾지 못했다. `python -m venv .venv`를 실행하고 가상환경의 Python 3.14.4가 기본 인터프리터와 분리되어 있는지 확인했다.
- 기본 폴더, 환경변수 예시, Git 제외 규칙, 기획 및 개발 순서를 작성했다.
