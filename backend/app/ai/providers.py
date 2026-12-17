"""LLM providers. Each returns ONE JSON object per step: {"tool_calls": [...]} or {"final": {...}}.
Gemini/OpenAI use their native JSON output modes over plain REST (httpx). The mock is a
deterministic rule-based planner so the whole tutor works offline with no API key."""
import json
import re
from dataclasses import dataclass, field
from typing import Protocol

import httpx

from .prompts import PHRASES, detect_intent


class ProviderError(Exception):
    pass


@dataclass
class AgentState:
    system: str
    context: dict                      # class, language, subject, lesson, progress, student message, pending...
    transcript: list[dict] = field(default_factory=list)  # [{"role": "user"|"assistant", "content": str}]
    observations: list[dict] = field(default_factory=list)  # [{"tool", "args", "ok", "result"}]
    step: int = 0

    def last(self, tool: str) -> dict | None:
        for o in reversed(self.observations):
            if o["tool"] == tool and o["ok"]:
                return o["result"]
        return None


class Provider(Protocol):
    name: str

    def complete(self, state: AgentState) -> dict: ...


def _parse_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        obj = json.loads(text)
    except json.JSONDecodeError as e:
        raise ProviderError(f"invalid JSON from model: {e}") from e
    if not isinstance(obj, dict):
        raise ProviderError("model output is not a JSON object")
    return obj


class GeminiProvider:
    name = "gemini"

    def __init__(self, api_key: str, model: str, timeout: float = 10.0, transport: httpx.BaseTransport | None = None):
        self.model = model
        self.client = httpx.Client(base_url="https://generativelanguage.googleapis.com", timeout=timeout,
                                   headers={"x-goog-api-key": api_key}, transport=transport)

    def complete(self, state: AgentState) -> dict:
        body = {
            "systemInstruction": {"parts": [{"text": state.system}]},
            "contents": [{"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                         for m in state.transcript],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.3, "maxOutputTokens": 800},
        }
        try:
            r = self.client.post(f"/v1beta/models/{self.model}:generateContent", json=body)
            r.raise_for_status()
            text = r.json()["candidates"][0]["content"]["parts"][0]["text"]
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
            raise ProviderError(f"gemini: {type(e).__name__}") from e
        return _parse_json(text)


class OpenAIProvider:
    name = "openai"

    def __init__(self, api_key: str, model: str, timeout: float = 10.0, transport: httpx.BaseTransport | None = None):
        self.model = model
        self.client = httpx.Client(base_url="https://api.openai.com", timeout=timeout,
                                   headers={"Authorization": f"Bearer {api_key}"}, transport=transport)

    def complete(self, state: AgentState) -> dict:
        body = {
            "model": self.model,
            "messages": [{"role": "system", "content": state.system}] + state.transcript,
            "response_format": {"type": "json_object"},
            "temperature": 0.3,
            "max_tokens": 800,
        }
        try:
            r = self.client.post("/v1/chat/completions", json=body)
            r.raise_for_status()
            text = r.json()["choices"][0]["message"]["content"]
        except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError) as e:
            raise ProviderError(f"openai: {type(e).__name__}") from e
        return _parse_json(text)


def _sentences(text: str, n: int) -> str:
    parts = re.split(r"(?<=[.!?।])\s+", text.strip())
    return " ".join(parts[:n])


class MockProvider:
    """Rule-based planner: picks tools from intent keywords (en/hi/kn) and writes a templated,
    localized reply from curriculum text returned by the tools."""
    name = "mock"

    def complete(self, state: AgentState) -> dict:
        ctx = state.context
        ev = state.last("evaluate_student_answer")
        if ev is not None:
            return self._answer_flow(state, ev)
        intent = detect_intent(ctx["message"])
        if not ctx.get("lesson_id") and intent != "next":
            return {"final": None}  # nothing retrieved -> agent falls back
        return self._intent_flow(state, intent)

    # -- the child answered a pending question --
    def _answer_flow(self, state: AgentState, ev: dict) -> dict:
        ctx, P = state.context, PHRASES[state.context["language"]]
        lid, pq = ctx["lesson_id"], ctx["pending_question"]
        if not ev["correct"]:
            if state.step == 0:
                return {"tool_calls": [
                    {"name": "detect_misconception", "args": {"lesson_id": lid, "question_id": pq["question_id"], "answer": ctx["message"]}},
                    {"name": "generate_hint", "args": {"lesson_id": lid, "question_id": pq["question_id"],
                                                       "level": 2 if ctx.get("wrong_attempts", 0) >= 1 else 1}},
                ]}
            if ctx.get("wrong_attempts", 0) >= 2 and state.last("generate_practice_question") is None and state.step == 1:
                return {"tool_calls": [{"name": "generate_practice_question",
                                        "args": {"lesson_id": lid, "difficulty": 1, "exclude_question_ids": [pq["question_id"]]}}]}
            hint = state.last("generate_hint") or {}
            mis = (state.last("detect_misconception") or {}).get("misconception")
            parts = [ev["feedback"]]
            if mis:
                parts.append(mis["explanation"])
            practice = state.last("generate_practice_question")
            if practice and practice.get("question"):  # several misses: explain, then an easier question
                parts += [P["explain_after_tries"].format(explanation=ev["explanation"]),
                          P["try_this"].format(prompt=practice["question"]["prompt"])]
                return {"final": {"text": " ".join(parts), "explanation_type": "simplified",
                                  "follow_up_question_id": practice["question"]["id"], "follow_up_lesson_id": lid}}
            parts.append(P["hint"].format(hint=hint.get("hint", "")))
            if hint.get("example"):
                parts.append(P["think"].format(example=hint["example"]))
            parts.append(P["try_again"].format(prompt=ctx["pending_prompt"]))
            return {"final": {"text": " ".join(parts), "explanation_type": "feedback",
                              "follow_up_question_id": pq["question_id"], "follow_up_lesson_id": lid}}

        if state.step == 0:
            return {"tool_calls": [{"name": "get_student_progress", "args": {"lesson_id": lid}}]}
        if state.step == 1:
            prog = (state.last("get_student_progress") or {}).get("lessons") or [{}]
            mastery = prog[0].get("mastery", 0.0)
            cur = ctx.get("pending_difficulty", 1)
            target = min(3, cur + 1) if mastery >= 0.6 else cur
            return {"tool_calls": [
                {"name": "generate_practice_question", "args": {"lesson_id": lid, "difficulty": target,
                                                                "exclude_question_ids": [ctx["pending_question"]["question_id"]]}},
            ]}
        practice = state.last("generate_practice_question") or {}
        q = practice.get("question")
        if not q and state.last("recommend_next_activity") is None:  # lesson finished: suggest another one
            return {"tool_calls": [{"name": "recommend_next_activity", "args": {"exclude_lesson_ids": [lid]}}]}
        parts = [ev["feedback"], _sentences(ev["explanation"], 2)]
        if q:
            if practice.get("mastery", 0) >= 0.75:
                parts.append(P["praise_streak"])
            parts.append(P["next_q"].format(prompt=q["prompt"]))
            return {"final": {"text": " ".join(parts), "explanation_type": "question",
                              "follow_up_question_id": q["id"], "follow_up_lesson_id": lid}}
        parts.append(P["lesson_done"])
        rec = (state.last("recommend_next_activity") or {}).get("recommendation")
        if rec:
            parts.append(P["recommend"].format(title=rec["title"], reason=rec["reason"]))
        return {"final": {"text": " ".join(parts), "explanation_type": "feedback"}}

    # -- a normal message --
    def _intent_flow(self, state: AgentState, intent: str) -> dict:
        ctx, P = state.context, PHRASES[state.context["language"]]
        lid = ctx["lesson_id"]
        if state.step == 0:
            if intent == "next":
                return {"tool_calls": [{"name": "recommend_next_activity", "args": {}}]}
            return {"tool_calls": [
                {"name": "get_lesson", "args": {"lesson_id": lid}},
                {"name": "generate_practice_question",
                 "args": {"lesson_id": lid, **({"difficulty": 1} if intent in ("simpler", "hint") else {})}},
            ]}
        lesson = state.last("get_lesson")
        practice = state.last("generate_practice_question") or {}
        q = practice.get("question")
        if intent == "hint" and q and state.last("generate_hint") is None:
            return {"tool_calls": [{"name": "generate_hint", "args": {"lesson_id": lid, "question_id": q["id"]}}]}

        if intent == "next":
            rec = (state.last("recommend_next_activity") or {}).get("recommendation")
            if not rec:
                return {"final": None}
            return {"final": {"text": P["recommend"].format(title=rec["title"], reason=rec["reason"]),
                              "explanation_type": "question"}}
        if lesson is None:
            return {"final": None}
        # only show examples that don't contain the answer to the question we're about to ask
        safe = practice.get("safe_examples", []) if q else lesson["examples"]
        example = P["example"].format(example=safe[0]) if safe else ""
        if intent == "example":
            shown = lesson["examples"][:2]  # the child asked for examples: show them ...
            parts, etype = ([P["example"].format(example=shown[0])] + shown[1:]) if shown else [], "example"
            if q and not all(e in safe for e in shown):
                q = None  # ... and don't follow up with a question they just saw answered
        elif intent == "simpler":
            concept = (lesson["concepts"] or [lesson["explanation"]])[0]
            parts, etype = [P["simple"].format(concept=concept), example], "simplified"
        elif intent == "hint":
            hint = state.last("generate_hint") or {}
            parts, etype = [P["hint"].format(hint=hint.get("hint", ""))], "hint"
        elif intent == "practice":
            parts, etype = [], "question"
        else:
            parts, etype = [P["lets_learn"].format(title=lesson["title"]), _sentences(lesson["explanation"], 3),
                            example], "concept"
        final = {"text": "", "explanation_type": etype}
        if q:
            parts.append(P["try_this"].format(prompt=q["prompt"]))
            final.update(follow_up_question_id=q["id"], follow_up_lesson_id=lid)
        final["text"] = " ".join(p for p in parts if p)
        return {"final": final}


def get_provider(settings) -> Provider:
    if settings.ai_provider == "gemini" and settings.gemini_api_key:
        return GeminiProvider(settings.gemini_api_key, settings.gemini_model, settings.ai_timeout_s)
    if settings.ai_provider == "openai" and settings.openai_api_key:
        return OpenAIProvider(settings.openai_api_key, settings.openai_model, settings.ai_timeout_s)
    return MockProvider()
