const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { test } = require('node:test')
const { convert } = require('../dist/convert.js')

function report(...assertionResults) {
  return JSON.stringify({ testResults: [{ assertionResults }] })
}

function run(args, input = '') {
  const result = spawnSync(process.execPath, ['dist/cli.js', ...args], { input, encoding: 'utf8', timeout: 5000 })
  assert.ifError(result.error)
  assert.equal(result.signal, null)
  return result
}

test('keeps ordinary failed assertions and excludes paths, messages and logs', () => {
  const text = JSON.stringify({
    success: false,
    testResults: [{
      name: 'billing.test.js',
      message: 'suite diagnostics',
      status: 'failed',
      assertionResults: [
        { fullName: '  Billing retries  ', status: 'failed', failureMessages: ['details'] },
        { fullName: 'Billing confirms', status: 'passed', duration: 14 },
      ],
    }],
  })
  assert.deepEqual(JSON.parse(convert(text).json), [
    { name: 'Billing retries', status: 'failed' },
    { name: 'Billing confirms', status: 'passed' },
  ])
})

test('converts genuinely empty reports to an empty array', () => {
  assert.deepEqual(convert('{"testResults":[]}'), { json: '[]\n', skipped: 0 })
})

test('rejects malformed JSON and invalid report, suite and assertion shapes', () => {
  assert.throws(() => convert('['), /Invalid JSON/)
  for (const text of ['null', '[]', '{}', '{"testResults":null}']) {
    assert.throws(() => convert(text), /testResults/)
  }
  assert.throws(() => convert('{"testResults":[null]}'), /assertionResults/)
  for (const test of [null, {}, { fullName: ' ' }, { fullName: 17 }]) {
    assert.throws(() => convert(report(test)), /non-empty fullName/)
  }
  assert.throws(() => convert(report({ fullName: 'Check' })), /status/)
})

test('rejects duplicate trimmed names across suites', () => {
  const testResults = ['Login', ' Login '].map(fullName => ({
    assertionResults: [{ fullName, status: 'passed' }],
  }))
  assert.throws(() => convert(JSON.stringify({ testResults })), /Suite 2, assertion 1 repeats/)
})

test('detects suite failures without assertions and unknown suite statuses', () => {
  for (const error of [{ status: 'failed' }, { message: 'Setup failed' }, { testExecError: {} }]) {
    const testResults = [{ assertionResults: [], ...error }]
    assert.throws(() => convert(JSON.stringify({ testResults })), /failed without assertions/)
  }
  const testResults = [{ assertionResults: [], status: 'unknown' }]
  assert.throws(() => convert(JSON.stringify({ testResults })), /unknown status/)
})

test('caps emitted tests at 2,000 after excluding unexecuted cases', () => {
  const tests = Array.from({ length: 2000 }, (_, i) => ({ fullName: String(i), status: 'passed' }))
  const result = convert(report(...tests, { fullName: 'later', status: 'todo' }))
  assert.equal(JSON.parse(result.json).length, 2000)
  assert.throws(() => convert(report(...tests, { fullName: 'extra', status: 'failed' })), /2,000/)
})

test('enforces the exact 1 MiB serialized byte limit, including UTF-8 and newline', () => {
  const input = fullName => report({ fullName, status: 'passed' })
  const remaining = 1024 * 1024 - Buffer.byteLength(convert(input('é')).json)
  const name = 'é' + 'x'.repeat(remaining)
  assert.equal(Buffer.byteLength(convert(input(name)).json), 1024 * 1024)
  assert.throws(() => convert(input(name + 'x')), /exceeds 1 MiB/)
})

test('CLI reads both example files and emits JSON only', () => {
  for (const key of ['baseline', 'current']) {
    const result = run(['examples/' + key + '.json'])
    assert.equal(result.status, 0)
    assert.equal(result.stderr, '')
    const output = JSON.parse(result.stdout)
    assert.equal(output.length, 3)
    assert.equal(output.find(row => row.name.endsWith('once')).status, key === 'baseline' ? 'passed' : 'failed')
  }
})

test('CLI reads stdin and warns about omissions only on stderr', () => {
  const tests = ['skipped', 'pending', 'todo', 'disabled'].map(status => ({ fullName: status, status }))
  const result = run(['-'], report(...tests, { fullName: 'ready', status: 'passed' }))
  assert.equal(result.status, 0)
  assert.match(result.stderr, /omitted 4/)
  assert.deepEqual(JSON.parse(result.stdout), [{ name: 'ready', status: 'passed' }])
})

test('CLI rejects unusable input without partial stdout or private diagnostics', () => {
  const invalid = report(
    { fullName: 'earlier', status: 'passed' },
    { fullName: 'sensitive', status: 'unrecognized' },
  )
  for (const [args, input, pattern] of [
    [[], '', /Usage/],
    [['sensitive.missing'], '', /Cannot read/],
    [['-'], '[sensitive', /Invalid JSON/],
    [['-'], invalid, /assertion 2.*status/],
  ]) {
    const result = run(args, input)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, pattern)
    assert.doesNotMatch(result.stderr, /sensitive|earlier/)
  }
})
