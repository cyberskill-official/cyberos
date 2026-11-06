Follow these steps exactly, in order. Do not ask questions; there is no one to answer them.

1. Run `bash start.sh` in the repository root. If it fails, stop: commit and push `obs/` as it is and report the error. Change nothing else.
2. Read the recipe, the one `gen-draft-*.md` file under `/work/inputs/app/generation/`, and follow it exactly. Read only the files under `/work/inputs`. Write the three output files it names into `/work/out`.
3. Run `timeout -k 10 120 node /work/smoke.mjs`. It only tells whether the three files load. If it reports a problem, fix the three files and run it again; at most 8 runs in all.
4. Run `node /work/observe.mjs after > /work/obs/after.json`.
5. Commit `out/` and `obs/` and push the branch. Do not change, add or delete any other file.
