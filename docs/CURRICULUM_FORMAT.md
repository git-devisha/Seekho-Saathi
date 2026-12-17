# Curriculum file format

Files: `backend/app/curriculum/data/class{N}/{subject}.json` (subject ∈ math, evs, english, language). Each file is a JSON array of lessons:

```json
{
  "id": "c3-math-addition-carry",
  "class_level": 3,
  "subject": "math",
  "topic_key": "addition-with-carrying",
  "teaches_language": null,
  "source": {
    "framework": "NCERT",
    "reference": "Class 3 Mathematics learning outcome: adds 3-digit numbers with regrouping",
    "note": "Original explanation written for Seekho Saathi; aligned to the learning objective, not copied from a textbook."
  },
  "translations": {
    "en": {
      "title": "Adding with carrying",
      "objectives": ["..."],
      "concepts": ["..."],
      "explanation": "3-6 short sentences a child of this class understands.",
      "examples": ["Everyday Indian examples: mangoes, rupees, rotis, bus stop, cricket, mela..."],
      "activities": ["Something the child can do with objects at home/school."],
      "questions": [
        {
          "id": "q1",
          "type": "mcq | number | text",
          "prompt": "...",
          "options": ["only for mcq"],
          "answer": "exact correct answer (for mcq: one of options)",
          "accepted_answers": ["other acceptable spellings / numerals"],
          "explanation": "why this is right, child-friendly",
          "hint": "a smaller step, never the answer",
          "difficulty": 1,
          "misconceptions": [{"wrong_answer": "...", "label": "forgot-to-carry", "explanation": "gentle explanation"}]
        }
      ]
    },
    "hi": { "...same keys, natural Hindi in Devanagari..." },
    "kn": { "...same keys, natural Kannada in Kannada script..." }
  }
}
```

Rules
- Question `id`s, `type`, `difficulty`, misconception `label`s are identical across translations; numeric answers identical (ASCII digits in `answer`, native digits may go in `accepted_answers`).
- Write natural, age-appropriate text in each language — not literal translation. Short sentences.
- 4–6 questions per lesson, difficulties mixed 1→3, at least 2 misconceptions per math lesson.
- `english` subject: teaching English; `translations.hi/kn` explain in Hindi/Kannada but English words being taught stay in English.
- `language` subject: `teaches_language` is `"hi"` or `"kn"`; instructions are in the translation language, the content taught is in the target language.
- Original text only. Do not copy textbook passages, poems or stories.
