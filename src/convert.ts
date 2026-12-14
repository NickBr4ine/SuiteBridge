type TestResult = { name: string; status: 'passed' | 'failed' }
type JsonObject = Record<string, unknown>

const omitted = new Set(['pending', 'todo', 'skipped', 'disabled'])
const maxTests = 2_000
const maxBytes = 1_048_576

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON. Use a Jest --json report without console output.')
  }
}

function assertions(suite: unknown, label: string): unknown[] {
  if (!isObject(suite) || !Array.isArray(suite.assertionResults)) {
    throw new Error(`${label} needs an assertionResults array.`)
  }
  const status = suite.status
  if (status !== undefined && status !== 'passed' && status !== 'failed' &&
      !(typeof status === 'string' && omitted.has(status))) {
    throw new Error(`${label} has an unknown status.`)
  }
  if (!suite.assertionResults.length &&
      (status === 'failed' || suite.testExecError || suite.message || suite.failureMessage)) {
    throw new Error(`${label} failed without assertions. Resolve the suite error and rerun Jest.`)
  }
  return suite.assertionResults
}

/** Validate the entire report before returning any data to the caller. */
export function convert(text: string): { json: string; skipped: number } {
  const report = parseJson(text)
  if (!isObject(report) || !Array.isArray(report.testResults)) {
    throw new Error('Expected a Jest report with a testResults array.')
  }

  const names = new Set<string>()
  const results: TestResult[] = []
  let skipped = 0

  for (const [index, suite] of report.testResults.entries()) {
    const label = `Suite ${index + 1}`
    for (const [i, test] of assertions(suite, label).entries()) {
      const at = `${label}, assertion ${i + 1}`
      if (!isObject(test) || typeof test.fullName !== 'string' || !test.fullName.trim()) {
        throw new Error(`${at} needs a non-empty fullName.`)
      }
      const name = test.fullName.trim()
      if (names.has(name)) {
        throw new Error(`${at} repeats an earlier fullName. Give each test a unique name.`)
      }
      names.add(name)

      const status = test.status
      if (typeof status === 'string' && omitted.has(status)) {
        skipped++
        continue
      }
      if (status !== 'passed' && status !== 'failed') {
        throw new Error(`${at} has a missing or unknown status.`)
      }
      results.push({ name, status })
      if (results.length > maxTests) {
        throw new Error('RunDiff accepts up to 2,000 tests. Select a smaller set of suites.')
      }
    }
  }

  // Count the exact UTF-8 bytes sent to stdout, including the final newline.
  const json = JSON.stringify(results) + '\n'
  if (Buffer.byteLength(json) > maxBytes) {
    throw new Error('Output exceeds 1 MiB. Select fewer suites or shorten test names.')
  }
  return { json, skipped }
}
