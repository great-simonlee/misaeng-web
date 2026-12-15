// node --test src/lib/agents/agentDisplayName.test.mjs  (Node 22.18+/24 strips the .ts types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agentDisplayName, normalizePreferredName } from './agentDisplayName.ts'

test('preferred name goes in parentheses after the first name', () => {
  assert.equal(agentDisplayName('Seunghoon Lee', 'Simon'), 'Seunghoon (Simon) Lee')
  assert.equal(agentDisplayName('Seung Hoon Lee', 'Simon'), 'Seung (Simon) Hoon Lee')
  assert.equal(agentDisplayName('  Seunghoon   Lee ', ' Simon '), 'Seunghoon (Simon) Lee')
  assert.equal(agentDisplayName('Nguyen Van An', 'Andy'), 'Nguyen (Andy) Van An')
})

test('single-word license name', () => {
  assert.equal(agentDisplayName('Seunghoon', 'Simon'), 'Seunghoon (Simon)')
})

test('license name unchanged', () => {
  assert.equal(agentDisplayName('Seunghoon Lee', null), 'Seunghoon Lee')
  assert.equal(agentDisplayName('Seunghoon Lee', ''), 'Seunghoon Lee')
  assert.equal(agentDisplayName('Seunghoon Lee', '   '), 'Seunghoon Lee')
  assert.equal(agentDisplayName('Seunghoon Lee', 'seunghoon'), 'Seunghoon Lee')
  assert.equal(agentDisplayName('Simon Lee', 'Simon'), 'Simon Lee')
  assert.equal(agentDisplayName('Seunghoon Simon Lee', 'simon'), 'Seunghoon Simon Lee')
  assert.equal(agentDisplayName('Seunghoon (Simon) Lee', 'Simon'), 'Seunghoon (Simon) Lee')
  assert.equal(agentDisplayName('Mary Jane Watson', 'Mary Jane'), 'Mary Jane Watson')
})

test('contained means whole words, not a substring', () => {
  assert.equal(agentDisplayName('Alan Lee', 'Al'), 'Alan (Al) Lee')
})

test('no license name', () => {
  assert.equal(agentDisplayName(null, 'Simon'), '')
  assert.equal(agentDisplayName('', 'Simon'), '')
})

test('normalizePreferredName', () => {
  assert.deepEqual(normalizePreferredName(' Simon '), { ok: true, value: 'Simon' })
  assert.deepEqual(normalizePreferredName('Mary  Jane'), { ok: true, value: 'Mary Jane' })
  assert.deepEqual(normalizePreferredName("O’Neil"), { ok: true, value: "O'Neil" })
  assert.deepEqual(normalizePreferredName('J.-P.'), { ok: true, value: 'J.-P.' })
  assert.deepEqual(normalizePreferredName('José'), { ok: true, value: 'José' })
  assert.deepEqual(normalizePreferredName(''), { ok: true, value: null })
  assert.deepEqual(normalizePreferredName(null), { ok: true, value: null })
  for (const bad of ['승훈', 'Simon1', '-Simon', 'Simon!', 'a'.repeat(31), '(Simon)']) {
    assert.equal(normalizePreferredName(bad).ok, false, bad)
  }
  assert.equal(normalizePreferredName('a'.repeat(30)).ok, true)
})
