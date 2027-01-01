# Thread Graph

- `src/graph.js` is the whole graph. Run `node build.mjs` before the tests, because they use the built files.
- The version for Firefox must stay below 65,500 characters. The build stops above that.
- Raise `BUILD` in `src/graph.js` only with the first change after the owner has published the current version on the install page. A push is not a publication. Until then, changes collect under the same number.
- This repository is public. Do not add real posts by other people, copied threads or recordings.

## Commits

Commit and push to `main` after each approved release, with one commit for the release. Do not commit unfinished work.
