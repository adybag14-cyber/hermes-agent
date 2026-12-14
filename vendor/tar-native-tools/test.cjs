'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createRequire } = require('node:module')
const { pipeline, finished } = require('node:stream/promises')
const { test } = require('node:test')

const root = path.resolve(__dirname, '..', '..')
const modules = path.join(root, 'node_modules')
const lock = require('../../package-lock.json').packages

test('native installers get the adapter, packagers keep upstream tar', () => {
  const source = require.resolve('./index.cjs')
  for (const [key, entry] of Object.entries(lock)) {
    if (!entry.dependencies?.tar) continue
    const from = createRequire(path.join(root, key, 'package.json'))
    if (!fs.existsSync(path.join(root, key))) continue // platform-specific optional dependency
    const expected = key.endsWith('/node-gyp') || key.endsWith('/node-pre-gyp')
    assert.equal(from.resolve('tar') === source, expected, key)
    if (!expected) assert.equal(from('tar'), require('tar'))
  }
  for (const key of Object.keys(lock)) {
    if (key.endsWith('/tar') && lock[key].link) assert.equal(lock[key].resolved, 'vendor/tar-native-tools')
  }
  for (const name of ['tar', 'npm-tar']) {
    const entry = lock['node_modules/' + name]
    assert.equal(entry.version, '8.0.2')
    assert.equal(entry.integrity, lock['node_modules/tar'].integrity)
  }
})

test('round-trip a native-tool archive via stream and file APIs', async (t) => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'native-archive-'))
  t.after(() => fs.rmSync(work, { recursive: true, force: true }))
  const adapter = createRequire(path.join(modules, 'node-gyp', 'package.json'))('tar')
  const archive = path.join(work, 'test.tgz')
  const expected = Buffer.alloc(300000, 65)
  fs.mkdirSync(path.join(work, 'headers'))
  fs.writeFileSync(path.join(work, 'headers', 'native.h'), expected)
  await new Promise((resolve, reject) => {
    adapter.create({ cwd: work, gzip: true, file: archive }, ['headers/native.h'],
      (err) => err ? reject(err) : resolve())
  })
  for (const mode of ['pipe', 'pipeline', 'file']) {
    const cwd = path.join(work, mode)
    fs.mkdirSync(cwd)
    const seen = []
    const options = { cwd, strip: 1, onentry: (entry) => { seen.push(entry.path) } }
    if (mode === 'file') await adapter.extract({ ...options, file: archive })
    else if (mode === 'pipe') await finished(fs.createReadStream(archive).pipe(adapter.extract(options)))
    else await pipeline(fs.createReadStream(archive), adapter.extract(options))
    assert.equal(seen.length, 1)
    assert.deepEqual(fs.readFileSync(path.join(cwd, 'native.h')), expected)
  }
  await assert.rejects(pipeline(fs.createReadStream(archive),
    adapter.extract({ cwd: path.join(work, 'headers', 'native.h') })))
})
