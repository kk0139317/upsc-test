# JSON question-bank format

Each file holds 100 questions. Use schemaVersion 1. The data is UTF-8. All questions, options and explanations have English (en) and Devanagari Hinglish (hi) strings.

```json
{
  "schemaVersion": 1,
  "subjectId": "history",
  "subject": "History",
  "subjectHi": "इतिहास",
  "setId": "history-01",
  "title": "History Set 01",
  "durationMinutes": 120,
  "marking": {"correct": 2, "incorrect": -0.667, "skipped": 0},
  "questions": [
    {
      "id": "history-01-001",
      "topic": "Topic",
      "question": {"en": "English stem", "hi": "हिंदी प्रश्न"},
      "options": [
        {"en": "First option", "hi": "पहला विकल्प"},
        {"en": "Second option", "hi": "दूसरा विकल्प"},
        {"en": "Third option", "hi": "तीसरा विकल्प"},
        {"en": "Fourth option", "hi": "चौथा विकल्प"}
      ],
      "answer": 0,
      "explanation": {"en": "Explanation", "hi": "व्याख्या"},
      "sourceType": "original",
      "format": "Single choice",
      "negative": false
    }
  ]
}
```

The example is abbreviated to one question. A complete valid file contains 100 distinct IDs. Answer indexes are zero-based (0 represents the first option); retakes randomise the displayed letters without modifying the source data.

Import via the dashboard or add files to the local project's question-bank/<subjectId>/ directory. Use a new globally unique setId. Topic labels feed results. The Polity files contain answers; keep them closed before your assessment.
