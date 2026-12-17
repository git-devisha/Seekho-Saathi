"""Lexical (BM25) retrieval over lesson chunks. Swap in a semantic retriever via the `Retriever` protocol."""
import threading
import unicodedata
from dataclasses import dataclass
from typing import Protocol

from rank_bm25 import BM25Okapi
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models
from .evaluation import _DIGITS


@dataclass(frozen=True)
class Chunk:
    lesson_id: str
    class_level: int
    subject: str
    topic_key: str
    language: str
    title: str
    reference: str
    kind: str  # overview | explanation | examples | questions
    text: str
    score: float = 0.0


class Retriever(Protocol):
    def search(self, query: str, *, language: str, class_level: int | None = None, subject: str | None = None,
               topic_key: str | None = None, lesson_id: str | None = None, k: int = 3) -> list[Chunk]: ...


def words(text: str) -> list[str]:
    """Split on punctuation/symbols/spaces; keep letters, combining marks (matras) and digits."""
    out, cur = [], []
    for ch in text.translate(_DIGITS).lower():
        if unicodedata.category(ch)[0] in "LMN":
            cur.append(ch)
        elif cur:
            out.append("".join(cur))
            cur = []
    if cur:
        out.append("".join(cur))
    return out


def tokenize(text: str) -> list[str]:
    """Words plus character trigrams — trigrams give partial matches across inflections
    (Kannada/Hindi suffixes, 'add'/'adding')."""
    toks = []
    for w in words(text):
        toks.append(w)
        if len(w) > 3:
            padded = f"^{w}$"
            toks += [padded[i:i + 3] for i in range(len(padded) - 2)]
    return toks


def chunk_lesson(row: models.Lesson) -> list[Chunk]:
    chunks = []
    ref = row.data["source"]["reference"]
    for lang, t in row.data["translations"].items():
        qs = " ".join(q["prompt"] + " " + q["explanation"] for q in t["questions"])
        parts = {
            "overview": " ".join([t["title"], *t["objectives"], *t["concepts"]]),
            "explanation": t["explanation"],
            "examples": " ".join(t["examples"] + t["activities"]),
            "questions": qs,
        }
        for kind, body in parts.items():
            chunks.append(Chunk(row.id, row.class_level, row.subject, row.topic_key, lang, t["title"], ref, kind,
                                f"{t['title']}. {body}"))
    return chunks


class BM25Retriever:
    def __init__(self, rows: list[models.Lesson]):
        self.chunks = [c for r in rows for c in chunk_lesson(r)]
        self.langs = {r.id: set(r.data["translations"]) for r in rows}
        self.bm25 = BM25Okapi([tokenize(c.text) for c in self.chunks]) if self.chunks else None

    def _ranked(self, scores, query_lang: str, **filters) -> list[Chunk]:
        hits = []
        for c, s in zip(self.chunks, scores):
            # lesson's own language if translated, else its English text (cross-language fallback)
            want = query_lang if query_lang in self.langs[c.lesson_id] else "en"
            if c.language != want or s <= 0:
                continue
            if any(v is not None and getattr(c, k) != v for k, v in filters.items()):
                continue
            hits.append((s, c))
        hits.sort(key=lambda x: -x[0])
        return [Chunk(**{**c.__dict__, "score": round(float(s), 4)}) for s, c in hits]

    def search(self, query, *, language, class_level=None, subject=None, topic_key=None, lesson_id=None, k=3):
        if self.bm25 is None:
            return []
        q = tokenize(query)
        scores = self.bm25.get_scores(q) if q else [0.0] * len(self.chunks)
        strict = dict(class_level=class_level, subject=subject, topic_key=topic_key, lesson_id=lesson_id)
        # Relax filters step by step rather than return nothing; then try English text.
        for f in (strict, {**strict, "subject": None, "topic_key": None, "lesson_id": None},
                  {"class_level": None, "subject": subject}):
            for lang in dict.fromkeys([language, "en"]):
                hits = self._ranked(scores, lang, **f)
                if hits:
                    return hits[:k]
        return []


_lock = threading.Lock()
_cache: dict[tuple, BM25Retriever] = {}


def get_retriever(db: Session) -> Retriever:
    """Index is rebuilt when the lesson set changes (keyed by DB + count + content fingerprint)."""
    count = db.scalar(select(func.count()).select_from(models.Lesson))
    key = (str(db.get_bind().url), count, _fingerprint_seed)
    with _lock:
        if key not in _cache:
            _cache.clear()
            _cache[key] = BM25Retriever(list(db.scalars(select(models.Lesson))))
        return _cache[key]


_fingerprint_seed = 0


def invalidate() -> None:
    """Call after lessons change (seed)."""
    global _fingerprint_seed
    _fingerprint_seed += 1
