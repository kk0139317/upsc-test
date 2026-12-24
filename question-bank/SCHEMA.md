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
  "chapter": "Ancient History",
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

The optional set-level `chapter` is a name of up to 120 characters. A set with no chapter goes under **Merged** in its subject. Individual question topics and chapters are separate from the set's chapter.

Import via the dashboard or add files to `question-bank/<subjectId>/`. The dashboard lets you use the subject and chapter from each JSON file, choose existing ones, or create them for the files you are uploading. Use a new globally unique `setId`. Topic labels feed results. The Polity files contain answers, so keep them closed before your assessment.
