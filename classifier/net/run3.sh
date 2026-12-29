#!/bin/sh
# The whole comparison. Run it in classifier/. The same command continues after a stop, because each finished part is saved.
cd "$(dirname "$0")/.."; PY=.venv/bin/python; export PYTHONUNBUFFERED=1
arm() { for s in 0 1 2; do $PY net/compare3.py arm=$1 size=$2 folds=$3 seed=$s || exit 1; done; }
(arm old full 0,1,2,3,4) & a=$!; (arm old small 0,1,2,3,4) & b=$!
$PY net/teacher3.py || { kill $a $b; exit 1; }
wait $a || exit 1; wait $b || exit 1; echo 'baseline ready, now the new training'
(arm new full 0,1) & a=$!; (arm new full 2,3) & b=$!; (arm new small 0,1) & c=$!; (arm new small 2,3) & d=$!
for p in $a $b $c $d; do wait $p || exit 1; done; $PY net/score3.py; echo done
