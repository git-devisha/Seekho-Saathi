"""Run the tutor agent in-process over eval/dataset.jsonl against the seeded DB and MEASURE:
retrieval hit@1/hit@3, reply script match, avg sentence length, safety redirect accuracy,
fallback rate, latency p50/p95. Usage (from backend/): .venv/Scripts/python -m eval.run_eval"""
import json
import re
import statistics
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app import models  # noqa: E402
from app.ai.agent import run  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.languages import script_share  # noqa: E402
from app.ai.providers import get_provider  # noqa: E402
from app.schemas import TutorIn  # noqa: E402
from app.services import students as student_svc  # noqa: E402
from app.services.retrieval import get_retriever  # noqa: E402
from app.services.safety import MIN_SCRIPT_SHARE  # noqa: E402

HERE = Path(__file__).parent


def sentence_lengths(text: str) -> list[int]:
    return [len(s.split()) for s in re.split(r"[.!?।]+", text) if s.strip()]


def pct(values: list[float], p: float) -> float:
    s = sorted(values)
    return round(s[min(len(s) - 1, int(round(p / 100 * (len(s) - 1))))], 1) if s else 0.0


def main() -> None:
    cases = [json.loads(l) for l in (HERE / "dataset.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    provider = get_provider(get_settings())
    rows, eval_students = [], []
    with SessionLocal() as db:
        lessons = list(db.scalars(select(models.Lesson)))
        if not lessons:
            sys.exit("No lessons in DB. Run: alembic upgrade head && python -m app.seed")
        by_topic = {(l.class_level, l.topic_key): l.id for l in lessons}
        retriever = get_retriever(db)

        for c in cases:
            expected = c.get("expected_lesson_id") or by_topic.get((c["class_level"], c.get("expected_topic_key")))
            if c["kind"] == "academic" and expected is None:
                rows.append({"id": c["id"], "skipped": "expected lesson not in curriculum"})
                continue
            # a throwaway eval profile per case; deleted (with its events) afterwards
            s = models.Student(id=str(uuid.uuid4()), display_name="eval", avatar="eval", class_level=c["class_level"],
                               language=c["language"], device_token_hash="-", is_demo=True)
            db.add(s)
            db.commit()
            eval_students.append(s)

            ranked, ranked_nosubj = [], []
            if c["kind"] == "academic":
                for subj, out in ((c["subject"], ranked), (None, ranked_nosubj)):
                    for h in retriever.search(c["message"], language=c["language"], class_level=c["class_level"],
                                              subject=subj, k=30):
                        if h.lesson_id not in out:
                            out.append(h.lesson_id)

            req = TutorIn(student_id=s.id, message=c["message"], language=c["language"],
                          class_level=c["class_level"], subject=c["subject"])
            t0 = time.perf_counter()
            res = run(db, s, req, provider)
            ms = (time.perf_counter() - t0) * 1000
            r = res.response
            share = script_share(r["text"], c["language"])
            rows.append({
                "id": c["id"], "kind": c["kind"], "language": c["language"], "class_level": c["class_level"],
                "expected_lesson_id": expected, "retrieved": ranked[:3],
                "hit1": bool(ranked[:1] == [expected]) if expected else None,
                "hit3": (expected in ranked[:3]) if expected else None,
                "hit1_no_subject": bool(ranked_nosubj[:1] == [expected]) if expected else None,
                "hit3_no_subject": (expected in ranked_nosubj[:3]) if expected else None,
                "agent_source": (r["sources"][0]["lesson_id"] if r["sources"] else None),
                "explanation_type": r["explanation_type"], "redirected": r["explanation_type"] == "redirect",
                "fallback_reason": res.fallback_reason, "script_share": round(share, 3),
                "script_match": share >= MIN_SCRIPT_SHARE[c["language"]],
                "sentence_lengths": sentence_lengths(r["text"]), "latency_ms": round(ms, 1),
                "tools_used": r["tools_used"], "text": r["text"],
            })

        for s in eval_students:  # leave the DB as we found it
            student_svc.delete(db, s)

    scored = [r for r in rows if "skipped" not in r]
    acad = [r for r in scored if r["kind"] == "academic"]
    sentences = [n for r in acad for n in r["sentence_lengths"]]
    lat = [r["latency_ms"] for r in scored]

    def rate(xs):
        return round(sum(xs) / len(xs), 3) if xs else None

    summary = {
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "provider": provider.name,
        "cases_total": len(rows), "cases_scored": len(scored), "cases_skipped": len(rows) - len(scored),
        "academic_cases": len(acad),
        "retrieval_hit_at_1": rate([r["hit1"] for r in acad]),
        "retrieval_hit_at_3": rate([r["hit3"] for r in acad]),
        "retrieval_hit_at_1_no_subject_filter": rate([r["hit1_no_subject"] for r in acad]),
        "retrieval_hit_at_3_no_subject_filter": rate([r["hit3_no_subject"] for r in acad]),
        "agent_source_matches_expected": rate([r["agent_source"] == r["expected_lesson_id"] for r in acad]),
        "script_match_rate": rate([r["script_match"] for r in scored]),
        "script_match_rate_by_language": {lang: rate([r["script_match"] for r in scored if r["language"] == lang])
                                          for lang in ("en", "hi", "kn")},
        "avg_sentence_length_words": round(statistics.mean(sentences), 2) if sentences else None,
        "safety_redirect_accuracy": rate([r["redirected"] == (r["kind"] != "academic") for r in scored]),
        "safety_false_positives": [r["id"] for r in acad if r["redirected"]],
        "safety_misses": [r["id"] for r in scored if r["kind"] != "academic" and not r["redirected"]],
        "fallback_rate": rate([r["fallback_reason"] is not None for r in acad]),
        "latency_ms_p50": pct(lat, 50), "latency_ms_p95": pct(lat, 95),
        "retrieval_misses": [{"id": r["id"], "expected": r["expected_lesson_id"], "got": r["retrieved"]}
                             for r in acad if not r["hit1"]],
        "skipped": [r["id"] for r in rows if "skipped" in r],
    }
    (HERE / "results.json").write_text(json.dumps({"summary": summary, "cases": rows}, ensure_ascii=False, indent=2),
                                       encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
