import { readFileSync } from 'node:fs'
import { convert } from './convert'

const usage = 'Usage: node dist/cli.js <report.json | ->'

function readReport(source: string): string {
  try {
    const bytes = readFileSync(source === '-' ? 0 : source)
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Cannot read the report. Supply a readable UTF-8 file or use - for stdin.')
  }
}

function main(args: string[]): void {
  const source = args[0]
  if (args.length !== 1 || !source) throw new Error(usage)
  if (source === '--help') {
    process.stdout.write(usage + '\n')
    return
  }
  const { json, skipped } = convert(readReport(source))
  if (skipped) {
    console.error(`Warning: omitted ${skipped} unexecuted test(s) (pending, todo, skipped, or disabled).`)
  }
  process.stdout.write(json)
}

try {
  main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not convert this report.')
  process.exitCode = 1
}
