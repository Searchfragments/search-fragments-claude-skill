import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const BANNED = [
  'backed up',
  '100% correct',
  'never',
  'always',
  'guaranteed',
  'spell check',
  'citation checker',
  'claim checker',
  'built to decline rather than guess',
  'Successful arrival',
  'Confident drop-off',
]

const SKIP_DIRS = new Set(['.git', 'node_modules'])
const SKIP_FILES = new Set(['test/copy.test.mjs', '.github/workflows/test.yml'])

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const rel = full.replace(/^\.\//, '')
    if (statSync(full).isDirectory()) walk(full, files)
    else if (!SKIP_FILES.has(rel) && !SKIP_FILES.has(full)) files.push(full)
  }
  return files
}

function frontmatterDescription(text) {
  const match = text.match(/^description:\s*(.+)$/m)
  return match ? match[1].replace(/^["']|["']$/g, '') : ''
}

test('repo files contain no banned words and no HCA', () => {
  const files = walk('.')
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const lower = text.toLowerCase()
    for (const word of BANNED) {
      assert.equal(lower.includes(word.toLowerCase()), false, `${file} contains banned wording: ${word}`)
    }
    assert.equal(/\bHCA\b/.test(text), false, `${file} mentions HCA`)
  }
})

test('SKILL.md, plugin, marketplace, and package descriptions stay under 125 characters', () => {
  const skill = readFileSync('SKILL.md', 'utf8')
  const nested = readFileSync('skills/search-fragments-check/SKILL.md', 'utf8')
  const plugin = JSON.parse(readFileSync('.claude-plugin/plugin.json', 'utf8'))
  const market = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'))
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const items = [
    ['SKILL.md', frontmatterDescription(skill)],
    ['skills/search-fragments-check/SKILL.md', frontmatterDescription(nested)],
    ['plugin.json', plugin.description],
    ['marketplace.json', market.description],
    ['marketplace plugin', market.plugins[0].description],
    ['package.json', pkg.description],
  ]
  for (const [name, value] of items) {
    assert.ok(value, `${name} is missing a description`)
    assert.ok(value.length < 125, `${name} description is ${value.length} characters`)
  }
})

test('SKILL.md and README use homepage master wording and required install copy', () => {
  const skill = readFileSync('SKILL.md', 'utf8')
  const nested = readFileSync('skills/search-fragments-check/SKILL.md', 'utf8')
  const readme = readFileSync('README.md', 'utf8')
  assert.equal(skill, nested)
  assert.match(skill, /^name: search-fragments-check$/m)
  assert.match(
    skill,
    /Cross-check answers and research in one place: fact-check a document, an AI or agent answer, or a half-memory against every source, with sources\./,
  )
  assert.match(skill, /before Markdown notes, research drafts, or changed/i)
  assert.match(skill, /node scripts\/check-notes\.mjs/)
  assert.match(skill, /~\/\.claude\/skills\/search-fragments-check/)
  assert.match(skill, /Not reachable means this search reached nothing to continue from, not that it does not exist\./)
  assert.match(readme, /Note text is sent to `searchfragments.com` for checking; document text is not stored in the logs\./)
  assert.match(readme, /hello@searchfragments.com/)
  assert.match(readme, /~\/\.claude\/skills\//)
  assert.match(readme, /claude plugin marketplace add Searchfragments\/search-fragments-claude-skill/)
  assert.equal(
    readFileSync('scripts/check-notes.mjs', 'utf8'),
    readFileSync('skills/search-fragments-check/scripts/check-notes.mjs', 'utf8'),
  )
})
