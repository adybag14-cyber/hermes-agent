# Native installer archive compatibility

Use the regular repository-root lock, not a separate install in this folder.

The electron application still reaches two versions of `node-gyp` and
`@mapbox/node-pre-gyp`. Their pinned versions expect a writable stream
from `extract({cwd})` and a completion callback on `create()`. Upstream
tar 8 accepts an input stream and returns a promise instead. A blanket
version override therefore passes an advisory scan but breaks installs.

This private, narrowly scoped adapter changes only those call shapes.
It passes all archive bytes and options through the same tar 8 release as
the packaging dependencies. There is no archive parser here. The package
alias and unaliased release must have identical registry integrity hashes;
a valid installation must link the two legacy consumers to this directory.
No install scripts or registry-age exemptions are added.

From the root, check the lock and the stream contract:

```console
npm ci --ignore-scripts --no-audit
npm ls --all
node --test vendor/tar-native-tools/test.cjs
```

Re-run those checks after regenerating the root lock. Some npm versions can
resolve an override relative to the consumer during a targeted update;
do not accept a link to a non-existent nested directory. Remove the scoped
overrides and adapter when both consumers support the maintained API
under this repository's Node and package-age policies.
