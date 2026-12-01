"""FastAPI endpoints for host-managed and publicly readable recommendations."""

import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import closing
from html import escape
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Response, Security
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints

from .recommendation import AGENTS_PATH, recommend

DATABASE_PATH = Path(os.environ.get("RANDOM_PICK_DB_PATH", AGENTS_PATH.parent / "random-pick.sqlite3"))
FRONTEND_DIST = AGENTS_PATH.parents[1] / "frontend" / "dist"
MAP_WEIGHTS_PATH = AGENTS_PATH.with_name("map_weights.json")
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
AgentId = Annotated[str, StringConstraints(min_length=1, max_length=40)]
host_auth = HTTPBearer(auto_error=False)


class Participant(BaseModel):
    name: Name
    owned_agents: set[AgentId] = Field(default_factory=set, max_length=30)


class SessionInput(BaseModel):
    participants: list[Participant] = Field(min_length=1, max_length=5)
    map_name: Name | None = None
    fixed_picks: list[AgentId] = Field(default_factory=list, max_length=4)


class Assignment(BaseModel):
    participant: Name
    agent_id: str | None
    agent_name: str | None
    position: str | None


class Result(BaseModel):
    map_name: str | None
    assignments: list[Assignment]
    fixed_picks: list[str]
    missing_positions: list[str]
    unknown_team_slots: int
    used_map_weights: bool


class CreatedSession(BaseModel):
    id: str
    result_path: str
    host_token: str
    result: Result


def calculate(settings: SessionInput, previous_picks: list[str]) -> Result:
    weights = {}
    if settings.map_name:
        maps = json.loads(MAP_WEIGHTS_PATH.read_text(encoding="utf-8"))["maps"]
        map_key = settings.map_name.casefold()
        weights = next(
            (entry["weights"] for key, entry in maps.items() if map_key in (key, entry["name_ko"])),
            {},
        )
    try:
        draw = recommend(
            [participant.owned_agents for participant in settings.participants],
            fixed_picks=settings.fixed_picks,
            map_weights=weights,
            previous_picks=previous_picks,
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    catalog = json.loads(AGENTS_PATH.read_text(encoding="utf-8"))["agents"]
    agents = {agent["id"]: agent for agent in catalog}
    assignments = []
    for participant, agent_id in zip(settings.participants, draw.assignments, strict=True):
        agent = agents.get(agent_id)
        assignments.append(Assignment(
            participant=participant.name,
            agent_id=agent_id,
            agent_name=agent["name_ko"] if agent else None,
            position=agent["position"] if agent else None,
        ))
    return Result(
        map_name=settings.map_name,
        assignments=assignments,
        fixed_picks=settings.fixed_picks,
        missing_positions=list(draw.missing_positions),
        unknown_team_slots=draw.unknown_team_slots,
        used_map_weights=draw.used_map_weights,
    )


def create_app(database_path: Path = DATABASE_PATH) -> FastAPI:
    app = FastAPI(title="Random Pick")

    def connect() -> sqlite3.Connection:
        connection = sqlite3.connect(database_path)
        connection.row_factory = sqlite3.Row
        return connection

    def read_session(session_id: str) -> sqlite3.Row:
        with closing(connect()) as connection:
            row = connection.execute(
                "SELECT * FROM recommendation_sessions WHERE id = ?", (session_id,)
            ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Session not found.")
        return row

    @app.get("/api/agents")
    def list_agents():
        return json.loads(AGENTS_PATH.read_text(encoding="utf-8"))

    @app.post("/api/sessions", status_code=201)
    def create_session(settings: SessionInput, response: Response) -> CreatedSession:
        result = calculate(settings, [])
        session_id = secrets.token_urlsafe(18)
        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        with closing(connect()) as connection, connection:
            connection.execute(
                "INSERT INTO recommendation_sessions VALUES (?, ?, ?, ?, 0)",
                (session_id, token_hash, settings.model_dump_json(), result.model_dump_json()),
            )
        response.headers["Cache-Control"] = "no-store"
        return CreatedSession(
            id=session_id, result_path=f"/results/{session_id}", host_token=token, result=result
        )

    @app.get("/api/sessions/{session_id}")
    def get_result(session_id: str, response: Response) -> Result:
        response.headers["Cache-Control"] = "no-store"
        return Result.model_validate_json(read_session(session_id)["result"])

    @app.get("/results/{session_id}", response_class=HTMLResponse)
    def view_result(session_id: str) -> Response:
        session = read_session(session_id)
        headers = {"Cache-Control": "no-store", "X-Robots-Tag": "noindex"}
        frontend = FRONTEND_DIST / "index.html"
        if frontend.is_file():
            return FileResponse(frontend, media_type="text/html", headers=headers)

        result = Result.model_validate_json(session["result"])
        position_names = {
            "entry": "1선", "second_entry": "2선", "smokes": "연막",
            "initiator": "척후", "sentinel": "감시",
        }
        names = {
            agent["id"]: agent["name_ko"]
            for agent in json.loads(AGENTS_PATH.read_text(encoding="utf-8"))["agents"]
        }
        rows = "".join(
            f"<tr><td>{escape(item.participant)}</td>"
            f"<td>{escape(item.agent_name or '미배정')}</td>"
            f"<td>{position_names.get(item.position, '–')}</td></tr>"
            for item in result.assignments
        )
        missing = ", ".join(position_names[position] for position in result.missing_positions)
        fixed = ", ".join(escape(names.get(agent, agent)) for agent in result.fixed_picks)
        return HTMLResponse(
            f"""<!doctype html>
            <html lang="ko"><meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Random Pick 추천 결과</title>
            <main><h1>추천 결과</h1>
            <p>맵: {escape(result.map_name or '미선택')}</p>
            <table><thead><tr><th>참가자</th><th>요원</th><th>포지션</th></tr></thead>
            <tbody>{rows}</tbody></table>
            <p>고정 픽: {fixed or '없음'}</p>
            <p>픽을 모르는 팀원: {result.unknown_team_slots}명</p>
            <p>현재 비어 있는 포지션: {missing or '없음'}</p>
            <p><a href="">결과 새로고침</a></p></main>
            </html>""",
            headers=headers,
        )

    @app.put("/api/sessions/{session_id}")
    def reroll(
        session_id: str,
        response: Response,
        credentials: Annotated[HTTPAuthorizationCredentials | None, Security(host_auth)],
        settings: SessionInput | None = None,
    ) -> Result:
        session = read_session(session_id)
        if credentials is None:
            raise HTTPException(
                status_code=401, detail="Host token required.", headers={"WWW-Authenticate": "Bearer"}
            )
        supplied_hash = hashlib.sha256(credentials.credentials.encode()).hexdigest()
        if not secrets.compare_digest(supplied_hash, session["token_hash"]):
            raise HTTPException(status_code=403, detail="Invalid host token.")

        if settings is None:
            settings = SessionInput.model_validate_json(session["settings"])
        previous = Result.model_validate_json(session["result"])
        previous_picks = [item.agent_id for item in previous.assignments if item.agent_id is not None]
        result = calculate(settings, previous_picks)
        with closing(connect()) as connection, connection:
            update = connection.execute(
                """UPDATE recommendation_sessions
                   SET settings = ?, result = ?, revision = revision + 1
                   WHERE id = ? AND revision = ?""",
                (settings.model_dump_json(), result.model_dump_json(), session_id, session["revision"]),
            )
            if update.rowcount != 1:
                raise HTTPException(status_code=409, detail="Session changed. Retry the request.")
        response.headers["Cache-Control"] = "no-store"
        return result

    with closing(connect()) as connection, connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS recommendation_sessions (
                   id TEXT PRIMARY KEY,
                   token_hash TEXT NOT NULL,
                   settings TEXT NOT NULL,
                   result TEXT NOT NULL,
                   revision INTEGER NOT NULL
               )"""
        )
    if FRONTEND_DIST.is_dir():
        app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
    return app


app = create_app()
