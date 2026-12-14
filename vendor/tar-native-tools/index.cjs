'use strict'

// Only node-gyp and @mapbox/node-pre-gyp still consume the v6/v7 API.
// The pinned upstream v8 library owns parsing, validation and all file I/O.
const { PassThrough, Writable } = require('node:stream')
const tar = require('npm-tar')

function extract(options = {}, ...args) {
  if (options.file || options.f || options.input) return tar.extract(options, ...args)
  // The legacy installer pipes into extract(). Apply backpressure, and don't
  // signal completion or close until extraction has actually finished.
  const input = new PassThrough()
  const done = tar.extract({ ...options, input }, ...args)
  const sink = new Writable({
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback)
    },
    final(callback) {
      input.end()
      done.then(() => callback(), callback)
    },
    destroy(error, callback) {
      input.destroy()
      callback(error)
    },
  })
  done.catch((error) => sink.destroy(error))
  return sink
}

function create(options, files, callback) {
  const result = tar.create(options, files)
  if (typeof callback !== 'function') return result
  result.then(() => callback(null), callback)
}

module.exports = { ...tar, create, c: create, extract, x: extract }
