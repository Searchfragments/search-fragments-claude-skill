import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  BLOCK_START,
  DEFAULT_MAX_NOTES,
  LIMIT_MESSAGE,
  NOT_REACHABLE_NOTE,
  OVERSIZE_NOTICE,
  capNotes,
  checkNote,
  checkNotes,
  parseArgs,
} from '../scripts/check-notes.mjs'
import { initOk, jsonResponse, mockScan, recorder, scanResult, toolOk } from './helpers.mjs'

test('HTTP 429 prints the daily-limit message and exits 0', async () => {
  const err = []
  const { fetchImpl } = recorder(({ body }) => {
    if (body.method === 'initialize') return jsonResponse(initOk())
    if (body.method === 'notifications/initialized') return jsonResponse('', { status: 202 })
    return jsonResponse('too many', { status: 429 })
  })
  const result = await checkNote({
    text: 'A short wiki claim.',
    filePath: 'notes/a.md',
    fetchImpl,
    stdout() {},
    stderr(s) {
      err.push(s)
    },
  })
  assert.equal(result.exitCode, 0)
  assert.equal(result.limited, true)
  assert.equal(err.join('').includes(LIMIT_MESSAGE), true)
})

test('notes over 100,000 characters print a notice and skip the scan', async () => {
  const err = []
  let scanned = false
  const { fetchImpl } = recorder(() => {
    scanned = true
    return jsonResponse(initOk())
  })
  const result = await checkNote({
    text: 'x'.repeat(100_001),
    filePath: 'notes/big.md',
    fetchImpl,
    stdout() {},
    stderr(s) {
      err.push(s)
    },
  })
  assert.equal(result.exitCode, 0)
  assert.equal(result.oversized, true)
  assert.equal(scanned, false)
  assert.equal(err.join('').includes(OVERSIZE_NOTICE), true)
})

test('--write inserts the verdict block and a second run updates it in place', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-claude-'))
  const filePath = join(dir, 'curie.md')
  writeFileSync(filePath, '# Curie\n\nMarie Curie won two Nobel Prizes.\n')

  const firstScan = mockScan([
    {
      status: 'checked',
      verdict: 'supported',
      text: 'Marie Curie won two Nobel Prizes.',
      evidence: [{ title: 'Nobel', url: 'https://www.nobelprize.org/', quote: 'Nobel Prize' }],
    },
  ])
  await checkNote({
    filePath,
    write: true,
    fetchImpl: firstScan.fetchImpl,
    now: () => new Date('2026-12-28T00:00:00Z'),
    stdout() {},
    stderr() {},
  })
  const first = readFileSync(filePath, 'utf8')
  assert.ok(first.includes(BLOCK_START))
  assert.ok(first.includes('## Checked by Search Fragments'))
  assert.ok(first.includes('**Found** #search-fragments #found'))
  assert.ok(first.includes('https://www.nobelprize.org/'))
  assert.ok(first.includes('Marie Curie won two Nobel Prizes.'))

  const secondScan = mockScan([
    {
      status: 'checked',
      verdict: 'unsupported',
      text: 'Marie Curie won two Nobel Prizes.',
      evidence: [{ title: 'Nobel', url: 'https://www.nobelprize.org/', quote: 'Nobel Prize' }],
    },
  ])
  await checkNote({
    filePath,
    write: true,
    fetchImpl: secondScan.fetchImpl,
    now: () => new Date('2026-12-29T00:00:00Z'),
    stdout() {},
    stderr() {},
  })
  const second = readFileSync(filePath, 'utf8')
  assert.equal(second.split(BLOCK_START).length, 2)
  assert.ok(second.includes('**Contradicted** #search-fragments #contradicted'))
  assert.ok(second.includes('Marie Curie won two Nobel Prizes.'))
  const scannedDoc = secondScan.calls.find((c) => c.body.method === 'tools/call').body.params.arguments.document
  assert.equal(scannedDoc.includes(BLOCK_START), false)
})

test('Not reachable points stay on the note and in the verdict block', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-claude-'))
  const filePath = join(dir, 'unsourced.md')
  const claim = 'A half-remembered follow-up study on the same ward.'
  writeFileSync(filePath, `# Notes\n\n${claim}\n`)

  const { fetchImpl } = mockScan([
    {
      status: 'checked',
      verdict: 'NOT_REACHABLE',
      text: claim,
      evidence: [],
    },
  ])
  await checkNote({
    filePath,
    write: true,
    fetchImpl,
    now: () => new Date('2026-12-28T00:00:00Z'),
    stdout() {},
    stderr() {},
  })
  const updated = readFileSync(filePath, 'utf8')
  assert.ok(updated.includes(claim))
  assert.ok(updated.includes('**Not reachable** #search-fragments #not-reachable'))
  assert.ok(updated.includes(NOT_REACHABLE_NOTE))
})

test('dash reads the note from stdin', async () => {
  let readFd = null
  const { fetchImpl } = mockScan([
    { status: 'checked', verdict: 'supported', text: 'Stdin claim.', evidence: [] },
  ])
  const result = await checkNotes({
    files: ['-'],
    fetchImpl,
    readFile(fd) {
      readFd = fd
      return 'Stdin claim.\n'
    },
    stdout() {},
    stderr() {},
  })
  assert.equal(readFd, 0)
  assert.equal(result.results[0].points[0].label, 'Found')
})

test('--json prints mapped verdicts', async () => {
  const out = []
  const { fetchImpl } = mockScan([
    { status: 'checked', verdict: 'partially_supported', text: 'A lead.', evidence: [] },
  ])
  const result = await checkNotes({
    files: ['notes/lead.md'],
    json: true,
    fetchImpl,
    readFile() {
      return 'A lead.\n'
    },
    stdout(s) {
      out.push(s)
    },
    stderr() {},
  })
  assert.equal(result.results[0].points[0].label, 'Leads')
  const parsed = JSON.parse(out.join(''))
  assert.equal(parsed[0].label, 'Leads')
})

test('default max-notes cap is 10 and extra notes are left for a later run', async () => {
  assert.equal(DEFAULT_MAX_NOTES, 10)
  const files = Array.from({ length: 12 }, (_, i) => `notes/n${i}.md`)
  const { selected, skipped, cap } = capNotes(files, 10)
  assert.equal(cap, 10)
  assert.equal(selected.length, 10)
  assert.equal(skipped.length, 2)

  const scanned = []
  const { fetchImpl } = recorder(({ body }) => {
    if (body.method === 'initialize') return jsonResponse(initOk(), { headers: { 'mcp-session-id': 'sess' } })
    if (body.method === 'notifications/initialized') return jsonResponse('', { status: 202 })
    scanned.push(body.params.arguments.document)
    return jsonResponse(
      toolOk(scanResult([{ status: 'checked', verdict: 'supported', text: body.params.arguments.document, evidence: [] }])),
    )
  })
  const err = []
  const result = await checkNotes({
    files,
    fetchImpl,
    readFile(path) {
      return `Claim in ${path}.\n`
    },
    stdout() {},
    stderr(s) {
      err.push(s)
    },
  })
  assert.equal(result.results.length, 10)
  assert.equal(scanned.length, 10)
  assert.equal(result.capped, true)
  assert.match(err.join(''), /max-notes cap of 10/)
})

test('--changed collects changed Markdown files', async () => {
  const scanned = []
  const { fetchImpl } = recorder(({ body }) => {
    if (body.method === 'initialize') return jsonResponse(initOk(), { headers: { 'mcp-session-id': 'sess' } })
    if (body.method === 'notifications/initialized') return jsonResponse('', { status: 202 })
    scanned.push(body.params.arguments.document)
    return jsonResponse(
      toolOk(scanResult([{ status: 'checked', verdict: 'supported', text: 'Changed note.', evidence: [] }])),
    )
  })
  const result = await checkNotes({
    changed: true,
    fetchImpl,
    listChanged() {
      return ['notes/changed.md']
    },
    readFile(path) {
      assert.equal(path, 'notes/changed.md')
      return 'Changed note.\n'
    },
    stdout() {},
    stderr() {},
  })
  assert.equal(result.results.length, 1)
  assert.equal(scanned.length, 1)
})

test('parseArgs reads files, --changed, --max-notes, --write, --json, and --run-tag', () => {
  const args = parseArgs([
    'a.md',
    'b.md',
    '--changed',
    '--max-notes',
    '3',
    '--write',
    '--json',
    '--run-tag',
    'claude-skill-e2e',
  ])
  assert.deepEqual(args.files, ['a.md', 'b.md'])
  assert.equal(args.changed, true)
  assert.equal(args.maxNotes, 3)
  assert.equal(args.write, true)
  assert.equal(args.json, true)
  assert.equal(args.runTag, 'claude-skill-e2e')
})
