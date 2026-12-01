"""Assign owned VALORANT agents while preserving fixed team picks."""

import json
import math
import random
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

POSITIONS = ("entry", "second_entry", "smokes", "initiator", "sentinel")
AGENTS_PATH = Path(__file__).resolve().parents[1] / "data" / "agents.json"


@dataclass(frozen=True)
class Recommendation:
    assignments: tuple[str | None, ...]
    missing_positions: tuple[str, ...]
    unknown_team_slots: int
    used_map_weights: bool


def recommend(
    owned_agents: Sequence[Collection[str]],
    *,
    fixed_picks: Sequence[str] = (),
    map_weights: Mapping[str, float] | None = None,
    previous_picks: Collection[str] = (),
    rng: random.Random | None = None,
) -> Recommendation:
    """Return one assignment per participant, in input order.

    Fixed picks and previous picks are agent IDs. Pass the previous team's
    recommended picks on a reroll. An unassigned participant receives None.
    """
    if not 1 <= len(owned_agents) <= 5 or len(owned_agents) + len(fixed_picks) > 5:
        raise ValueError("Expected 1–5 participants and at most 5 total team members.")
    if len(set(fixed_picks)) != len(fixed_picks):
        raise ValueError("Fixed picks must be unique.")

    catalog = json.loads(AGENTS_PATH.read_text(encoding="utf-8"))["agents"]
    positions = {agent["id"]: agent["position"] for agent in catalog}
    fixed = set(fixed_picks)
    available = [set(owned) for owned in owned_agents]
    unknown = fixed.union(*available).difference(positions)
    if unknown:
        raise ValueError(f"Unknown agent IDs: {', '.join(sorted(unknown))}")

    log_weights = {}
    for agent, weight in (map_weights or {}).items():
        if agent not in positions or not math.isfinite(weight) or weight <= 0:
            raise ValueError(f"Invalid map weight for {agent}.")
        log_weights[agent] = math.log(weight)

    rng = rng if rng is not None else random.Random()
    weighted = any(log_weights.values()) and rng.random() < 0.70
    options = [sorted(owned - fixed) for owned in available]
    participant_order = sorted(range(len(options)), key=lambda i: len(options[i]))
    assignments = [None] * len(options)
    used = set(fixed)
    covered = {positions[agent] for agent in fixed}
    previous = set(previous_picks)
    best_score = (-1, -1)
    samples = [None, None]  # Alternative team, then previous team as fallback.
    totals = [0.0, 0.0]

    def search(depth: int, assigned: int, log_weight: float) -> None:
        nonlocal best_score
        remaining = len(options) - depth
        upper_bound = (assigned + remaining, min(len(POSITIONS), len(covered) + remaining))
        if upper_bound < best_score:
            return

        if not remaining:
            score = (assigned, len(covered))
            if score > best_score:
                best_score = score
                samples[:] = [None, None]
                totals[:] = [0.0, 0.0]

            bucket = int(used - fixed == previous)
            mass = math.exp(log_weight / assigned) if weighted and assigned else 1.0
            totals[bucket] += mass
            if samples[bucket] is None or rng.random() * totals[bucket] < mass:
                samples[bucket] = tuple(assignments)
            return

        index = participant_order[depth]
        for agent in options[index]:
            if agent in used:
                continue
            position = positions[agent]
            new_position = position not in covered
            if new_position:
                covered.add(position)
            used.add(agent)
            assignments[index] = agent
            search(depth + 1, assigned + 1, log_weight + log_weights.get(agent, 0.0))
            used.remove(agent)
            if new_position:
                covered.remove(position)

        assignments[index] = None
        search(depth + 1, assigned, log_weight)

    search(0, 0, 0.0)
    result = samples[0] if samples[0] is not None else samples[1]
    assert result is not None
    filled = {positions[agent] for agent in result if agent is not None}
    return Recommendation(
        assignments=result,
        missing_positions=tuple(position for position in POSITIONS if position not in covered | filled),
        unknown_team_slots=5 - len(owned_agents) - len(fixed),
        used_map_weights=weighted,
    )
