# Structure

```
docs/notation.md      the notation and the counting rules: the contract between the reader and the counter
sets/                 the frozen test sets (readings in the notation, expected.json). Never edited.
sets/README.md        what each set is and how a score is counted
src/notation/         the notation's types, its parser and its printer
src/counter/          works rows, keeps the state of each size, returns the result for every line
src/messages.ts       the plain-words message for each result code
src/reader/           the model's instructions and the call that turns a pattern's text into a reading
src/score/            runs the counter on sets/ and counts hits and false alarms
src/cli/              the `check` and `score` commands
test/                 unit tests, property tests, and the worked example of docs/notation.md
.kiro/                specs, steering and hooks
```

- `src/notation` and `src/counter` import nothing outside themselves.
- One test file per module, named after it: `test/counter.test.ts`, `test/notation.property.test.ts`.
- Files and folders are lower-case with hyphens. Types are `PascalCase`, functions and variables `camelCase`.
