import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const roles = { duelist: '타격대', initiator: '척후대', controller: '전략가', sentinel: '감시자' };
const maps = [
  ['ascent', '어센트'], ['split', '스플릿'], ['fracture', '프랙처'], ['bind', '바인드'],
  ['breeze', '브리즈'], ['abyss', '어비스'], ['lotus', '로터스'], ['sunset', '선셋'],
  ['pearl', '펄'], ['summit', '서밋'], ['icebox', '아이스박스'], ['corrode', '코로드'], ['haven', '헤이븐'],
];
const DRAFT_KEY = 'random-pick:host-draft:v1';
const newParticipant = () => ({
  id: Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-'),
  name: '',
  owned_agents: null,
});

function loadDraft() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
    if (Array.isArray(draft?.participants) && draft.participants.length) return draft;
  } catch {
    // The screen remains usable if browser storage is unavailable.
  }
  return { participants: [newParticipant()] };
}

async function request(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(typeof data.detail === 'string' && response.status !== 409
      ? data.detail : response.status === 409 ? '결과가 변경됐습니다. 다시 시도해 주세요.' : '입력과 서버 연결을 확인해 주세요.');
  }
  return response.json();
}

function ImageCard({ name, src, selected, disabled, onClick }) {
  return (
    <button type="button" className="image-card" aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <img src={src} alt="" loading="lazy" />
      <span className="image-card-name">{name}</span>
      <span className="image-card-check" aria-hidden="true">{selected ? '✓' : ''}</span>
    </button>
  );
}

function AgentPicker({ agents, selected, onChange, limit, label }) {
  const [query, setQuery] = useState('');
  const [activeRole, setActiveRole] = useState('duelist');
  const needle = query.trim().toLowerCase();
  const visible = agents.filter(agent => agent.name_ko.includes(needle) || agent.id.includes(needle));
  const roleAgents = needle ? visible : visible.filter(agent => agent.official_role === activeRole);
  const toggle = (id) => onChange(selected.includes(id)
    ? selected.filter(selectedId => selectedId !== id)
    : [...selected, id]);
  return (
    <details className="picker">
      <summary>{label} <span>{selected.length}명 선택</span></summary>
      <div className="picker-body">
        <input aria-label={label + ' 검색'} value={query} onChange={event => setQuery(event.target.value)} placeholder="요원 검색" />
        <div className="agent-actions">
          {limit === undefined
            ? <button type="button" className="secondary" disabled={selected.length === agents.length} onClick={() => onChange(null)}>전체 선택</button>
            : <span className="muted">최대 {limit}명 선택</span>}
          <button type="button" className="secondary" disabled={!selected.length} onClick={() => onChange([])}>전체 해제</button>
        </div>
        <div className="agent-roles" role="group" aria-label="요원 역할군">
          {Object.entries(roles).map(([role, name]) => (
            <button type="button" className="secondary" key={role} aria-pressed={!needle && activeRole === role}
              onClick={() => { setActiveRole(role); setQuery(''); }}>
              <img src={'/roles/' + role + '.svg'} alt="" />{name}
            </button>
          ))}
        </div>
        <div className="image-grid agent-card-grid" role="group" aria-label={needle ? '요원 검색 결과' : roles[activeRole]}>
          {roleAgents.map(agent => {
            const active = selected.includes(agent.id);
            return <ImageCard key={agent.id} name={agent.name_ko} src={'/agents/' + agent.id + '.webp'}
              selected={active} disabled={!active && limit !== undefined && selected.length >= limit}
              onClick={() => toggle(agent.id)} />;
          })}
        </div>
        {!visible.length && <p className="muted">찾은 요원이 없습니다.</p>}
      </div>
    </details>
  );
}

function MapPicker({ selected, onChange }) {
  return (
    <div className="map-field">
      <div className="map-label">맵 <span className="muted">선택 사항</span></div>
      <details className="map-picker">
        <summary><span>{selected || '맵 선택'}</span><span className="map-chevron" aria-hidden="true" /></summary>
        <div className="map-panel" role="group" aria-label="맵 선택">
          <div className="image-grid">
            {maps.map(([id, name]) => (
              <ImageCard key={id} name={name} src={'/maps/' + id + '.webp'} selected={selected === name}
                onClick={() => onChange(selected === name ? '' : name)} />
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}

function LineupStage({ agents, busy, mapName, result }) {
  const mapId = maps.find(([, name]) => name === mapName)?.[0];
  const visibleResult = !busy && result;
  const entries = visibleResult ? [
    ...result.assignments,
    ...result.fixed_picks.map(id => ({ agent_id: id })),
  ] : [];

  return (
    <div className={'lineup-stage' + (busy ? ' is-drawing' : ' is-revealed')}>
      {mapId && <div className="lineup-scenery" style={{ backgroundImage: 'url(/lineup-maps/' + mapId + '.webp)' }} aria-hidden="true" />}
      <ul className="lineup-slots" aria-label={busy ? undefined : '추천 조합'} aria-hidden={busy}>
        {Array.from({ length: 5 }, (_, index) => {
          const assignment = entries[index];
          const agent = agents.find(item => item.id === assignment?.agent_id);
          return (
            <li className="lineup-slot" key={index} style={{ '--slot-delay': index * 100 + 'ms' }}>
              <div className="lineup-platform" aria-hidden="true" />
              {assignment && (
                <>
                  {agent && <img className="lineup-agent" src={'/lineup-agents/' + agent.id + '.webp'} alt=""
                    onError={event => {
                      const fallback = '/agents/' + agent.id + '.webp';
                      if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback;
                    }} />}
                  <div className="lineup-caption">
                    <span>{agent ? roles[agent.official_role] + ' · ' + agent.name_ko : '미배정'}</span>
                    {assignment.participant && <strong>{assignment.participant}</strong>}
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {busy && <p className="lineup-status" role="status">추천 조합을 뽑는 중…</p>}
    </div>
  );
}

function App() {
  const [draft] = useState(loadDraft);
  const [agents, setAgents] = useState([]);
  const [participants, setParticipants] = useState(draft.participants);
  const [selectedId, setSelectedId] = useState(draft.selectedId ?? draft.participants[0].id);
  const [mapName, setMapName] = useState(draft.mapName ?? '');
  const [fixed, setFixed] = useState(draft.fixed ?? []);
  const [session, setSession] = useState(draft.session ?? null);
  const [result, setResult] = useState(draft.result ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const setupHeading = useRef(null);
  const resultRegion = useRef(null);
  const hasDrawn = useRef(false);

  useEffect(() => {
    request('/api/agents').then(data => setAgents(data.agents))
      .catch(() => setError('요원 목록을 불러오지 못했습니다. 서버 연결을 확인하고 새로고침해 주세요.'));
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ participants, selectedId, mapName, fixed, session, result }));
    } catch {
      // The current setup remains in memory when storage is unavailable.
    }
  }, [participants, selectedId, mapName, fixed, session, result]);

  useEffect(() => {
    if (!hasDrawn.current) return;
    window.scrollTo(0, 0);
    (showResult ? resultRegion : setupHeading).current?.focus({ preventScroll: true });
  }, [showResult]);

  const slots = 5 - participants.length;
  const selectedIndex = Math.max(0, participants.findIndex(player => player.id === selectedId));
  const player = participants[selectedIndex];
  const allAgentIds = agents.map(agent => agent.id);
  const shareLink = session ? new URL(session.result_path, window.location.origin).href : '';
  const update = (id, change) => setParticipants(items => items.map(item => item.id === id ? { ...item, ...change } : item));

  function addParticipant() {
    const newPlayer = newParticipant();
    setParticipants(items => [...items, newPlayer]);
    setSelectedId(newPlayer.id);
  }

  function removeParticipant(index) {
    const remaining = participants.filter((_, position) => position !== index);
    if (player.id === participants[index].id) {
      setSelectedId(remaining[Math.min(index, remaining.length - 1)].id);
    }
    setParticipants(remaining);
  }

  function returnToSetup() {
    setError('');
    setShowResult(false);
  }

  async function submit(event) {
    event?.preventDefault();
    if (busy) return;
    const unnamed = participants.findIndex(item => !item.name.trim());
    if (unnamed !== -1) {
      setSelectedId(participants[unnamed].id);
      setError('참가자 ' + (unnamed + 1) + '의 닉네임을 입력해 주세요.');
      return;
    }
    hasDrawn.current = true;
    setShowResult(true);
    setBusy(true);
    setError('');
    setCopied(false);
    const settings = {
      participants: participants.map(({ name, owned_agents }) => ({
        name: name.trim(), owned_agents: owned_agents ?? allAgentIds,
      })),
      map_name: mapName.trim() || null,
      fixed_picks: fixed,
    };
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (session) headers.Authorization = 'Bearer ' + session.host_token;
      const requestResult = request(session ? '/api/sessions/' + session.id : '/api/sessions', {
        method: session ? 'PUT' : 'POST', headers, body: JSON.stringify(settings),
      });
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const [data] = await Promise.all([
        requestResult,
        new Promise(resolve => window.setTimeout(resolve, reducedMotion ? 0 : 2000)),
      ]);
      if (session) setResult(data);
      else {
        const { result: firstResult, ...sessionInfo } = data;
        setSession(sessionInfo);
        setResult(firstResult);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
    } catch {
      setError('자동으로 복사할 수 없습니다. 공유 화면 열기를 오른쪽 클릭해 링크 주소를 복사해 주세요.');
    }
  }

  return (
    <>
      <header className="top"><div className="shell">
        <button type="button" className="home-button" aria-label="Random Pick 메인" disabled={busy} onClick={returnToSetup}>
          <img className="mark" src="/valorant-mark.png" alt="" /> RANDOM PICK
        </button>
      </div></header>
      <main className={showResult ? 'shell result-shell' : 'shell'}>
        <div hidden={showResult}>
          <section className="intro">
            <h1 ref={setupHeading} tabIndex={-1}>요원 <em>랜덤 픽</em></h1>
            <p>방장이 조합을 뽑고, 친구들은 공유 링크에서 결과를 확인하세요.</p>
          </section>
          <div className="layout">
          <form onSubmit={submit} className="panel setup">
            <h2>추천 설정</h2>
            <fieldset disabled={busy}>
              <MapPicker selected={mapName} onChange={setMapName} />
              <div className="section-title"><h3>참가자 편집</h3><span>{selectedIndex + 1} / {participants.length}</span></div>
              <div className="player" key={player.id}>
                <label className="field">참가자 {selectedIndex + 1} 닉네임
                  <input maxLength={80} value={player.name} onChange={event => update(player.id, { name: event.target.value })} placeholder="닉네임 입력" />
                </label>
                <AgentPicker agents={agents} selected={player.owned_agents ?? allAgentIds}
                  onChange={owned_agents => update(player.id, { owned_agents })} label="보유 요원" />
              </div>
              <p className="hint">없는 요원은 선택을 해제하세요. 보유 목록을 모르면 전체 해제를 누르세요.</p>
              {slots > 0 && <AgentPicker agents={agents} selected={fixed} limit={slots} onChange={setFixed} label="다른 팀원 고정 픽 (선택)" />}
              <button className="primary draw" disabled={!agents.length} type="submit">
                {busy ? '추천 계산 중…' : session ? '다시 뽑기' : '추천 뽑기'}
              </button>
            </fieldset>
            {error && <p className="error" role="alert">{error}</p>}
          </form>
          <aside className="panel roster" aria-label="참가자 목록">
            <div className="section-title"><h2>참가자 목록</h2><span>{participants.length} / 5</span></div>
            <ol className="roster-list">
              {participants.map((item, index) => (
                <li key={item.id}>
                  <button type="button" className="roster-player" aria-pressed={item.id === player.id}
                    onClick={() => setSelectedId(item.id)}>
                    <strong>{item.name.trim() || '참가자 ' + (index + 1)}</strong>
                    <small>보유 요원 {(item.owned_agents ?? allAgentIds).length}명</small>
                  </button>
                  {participants.length > 1 && <button className="secondary" type="button" aria-label={'참가자 ' + (index + 1) + ' 삭제'}
                    onClick={() => removeParticipant(index)}>삭제</button>}
                </li>
              ))}
            </ol>
            <button className="secondary roster-add" type="button" disabled={slots <= fixed.length} onClick={addParticipant}>+ 참가자 추가</button>
            {result && <button className="secondary roster-last" type="button" onClick={() => {
              hasDrawn.current = true;
              setError('');
              setShowResult(true);
            }}>마지막 추천 결과</button>}
          </aside>
          </div>
        </div>
        {showResult && (
          <section className="result-page" aria-label="추천 결과" ref={resultRegion} tabIndex={-1}>
            <div className="result-nav">
              {(busy ? mapName : result?.map_name) && <p className="result-map">{busy ? mapName : result.map_name}</p>}
              {!busy && result && (
                <div className="result-share" aria-label="공유">
                  <button className="secondary" type="button" onClick={copyLink}>{copied ? '복사됨' : '링크 복사'}</button>
                  <a className="secondary" href={shareLink} target="_blank" rel="noreferrer">공유 화면 열기</a>
                </div>
              )}
            </div>
            {(busy || result) && <LineupStage agents={agents} busy={busy}
              mapName={busy ? mapName : result.map_name} result={result} />}
            {!busy && result && (
              <div className="result-actions">
                <button type="button" className="primary" onClick={() => submit()}>다시 뽑기</button>
              </div>
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </section>
        )}
      </main>
    </>
  );
}

function SharedResult({ sessionId }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([request('/api/agents', options), request('/api/sessions/' + sessionId, options)])
      .then(([catalog, result]) => setView({ agents: catalog.agents, result }))
      .catch(() => {
        if (!controller.signal.aborted) setError('추천 결과를 불러올 수 없습니다. 링크를 확인해 주세요.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [sessionId]);

  async function refresh() {
    setError('');
    setLoading(true);
    try {
      const result = await request('/api/sessions/' + sessionId);
      setView(current => ({ ...current, result }));
    } catch {
      setError('새 결과를 불러오지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className="top"><div className="shell"><img className="mark" src="/valorant-mark.png" alt="" /> RANDOM PICK</div></header>
      <main className="shell result-shell">
        <section className="result-page" aria-label="공유 추천 결과">
          {view && (
            <>
              <div className="result-nav">
                {view.result.map_name && <p className="result-map">{view.result.map_name}</p>}
                <div className="result-share">
                  <button type="button" className="secondary" disabled={loading} onClick={refresh}>결과 새로고침</button>
                </div>
              </div>
              <LineupStage agents={view.agents} busy={false} mapName={view.result.map_name} result={view.result} />
            </>
          )}
          {!view && loading && <p role="status">추천 결과를 불러오는 중…</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      </main>
    </>
  );
}

const sharedSessionId = window.location.pathname.match(/^\/results\/([\w-]+)\/?$/)?.[1];
createRoot(document.getElementById('root')).render(sharedSessionId ? <SharedResult sessionId={sharedSessionId} /> : <App />);
