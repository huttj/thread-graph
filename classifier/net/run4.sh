#!/bin/sh
# Trains everything for the ten moves: the teacher, the limits, and both nets. Run it in classifier/. The same command continues after a stop: the finished parts of the teacher are saved.
cd "$(dirname "$0")/.."; PY=.venv/bin/python; export PYTHONUNBUFFERED=1
node net/turns.mjs && node net/ends.mjs || exit 1
$PY net/teacher4.py || exit 1; echo '[progress] teacher ready, now the small nets'
$PY net/kinds-limits.py & a=$!; $PY net/kinds-export.py small & b=$!; $PY net/kinds-export.py full & c=$!
for p in $a $b $c; do wait $p || exit 1; done; echo done
