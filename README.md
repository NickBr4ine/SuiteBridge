# SuiteBridge

Convert a Jest JSON report into a local [RunDiff](https://github.com/NickBr4ine/RunDiff) comparison file. SuiteBridge keeps each executed test's full name and outcome. It drops file paths, logs, timing data and failure details. The CLI runs locally and has no runtime dependencies.

## Try the example

Use Node.js 22.14 or later and npm. In the project root, run these commands in a shell with UTF-8 redirection.

```sh
npm ci
npm run build
npm test
node dist/cli.js examples/baseline.json > before.json
node dist/cli.js - < examples/current.json > after.json
```

Open RunDiff and select **Load reports**. Choose `before.json` for the baseline and `after.json` for the current run. Select **Compare runs**. The sample contains three checkout tests. Applying a coupon once regresses, removing expired coupons is fixed, and calculating shipping stays green.

## Convert your own results

In a project that already uses Jest, generate a report with `npx jest --json --outputFile=jest-results.json`. Supply that file to the built CLI. A failed test run can still produce a valid report, so check for the report even if Jest exits with a failure.

```sh
node dist/cli.js jest-results.json > run.json
```

Use `-` instead of the filename to read standard input. Always redirect to a different file from the source. The shell truncates the destination before starting the command.

### Format and validation

The input is one UTF-8 JSON object. Each item in `testResults` contains an `assertionResults` array. For example, this input records one failed assertion.

```json
{"testResults":[{"assertionResults":[{"fullName":"Checkout applies a coupon once","status":"failed"}]}]}
```

Standard output contains a single JSON array in report order.

```json
[{"name":"Checkout applies a coupon once","status":"failed"}]
```

- Each assertion needs a non-empty string `fullName`. Surrounding whitespace is trimmed. Names are case-sensitive and must be unique across suites, including omitted tests. Avoid embedding sensitive values in test names.
- Only `passed` and `failed` assertions appear in the output. The CLI omits `pending`, `skipped`, `todo` and `disabled` assertions with a warning on standard error. A run with no executed tests yields `[]`. Tests omitted in one run can appear added or removed in RunDiff.
- Malformed reports, unknown statuses, suite failures without assertions and output above 2,000 tests or 1 MiB cause exit code 1 with a diagnostic on standard error and no JSON on standard output. Successful conversions exit with code 0.
- The CLI buffers the full report and validates the serialized output before writing. Use smaller test groups for large runs. Match tests by stable full names across runs.

## Development

`npm test` builds the TypeScript sources and runs unit and CLI checks using Node's built-in test runner. The converter in [src/convert.ts](src/convert.ts) handles validation and mapping. [src/cli.ts](src/cli.ts) handles file access, stdin and output streams.
