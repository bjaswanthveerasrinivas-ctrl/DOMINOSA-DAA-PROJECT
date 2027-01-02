function runBacktracking(recordTrace = false, options = {}) {
    const started = performance.now();
    const nodeLimit = options.nodeLimit ?? 180000;
    const timeLimit = options.timeLimitMs ?? 350;
    const used = Array.from({ length: rows }, () =>
Array(cols).fill(false));
    const usedTypes = new Set(), result = [], trace = [];
    let nodes = 0, backtracks = 0, pruned = 0, deadEnds = 0, nextId = 1,
timedOut = false;

    function visit(parentId, depth) {
        if (++nodes > nodeLimit || performance.now() - started > timeLimit)
{
            timedOut = true;
            return false;
        }
        let idx = 0;
        while (idx < rows * cols && used[Math.floor(idx / cols)][idx %
cols]) idx++;
        if (idx === rows * cols) return true;

       const r = Math.floor(idx / cols), c = idx % cols;
       let legalBranches = 0;

       for (const [nr, nc] of [[r, c + 1], [r + 1, c]]) {
           if (nr >= rows || nc >= cols || used[nr][nc]) continue;
           const key = pairKey(grid[r][c], grid[nr][nc]);
           if (usedTypes.has(key)) {
               pruned++;
               if (recordTrace && trace.length < 900) {
                   trace.push({
                       id: nextId++, parentId, depth, type: 'prune',
                       label: 'DUP',
                        reason: `Pruned: domino type ${key} is already
used.`
                    });
                }
                continue;
            }
            legalBranches++;
            const id = nextId++;
            const pair = { r1: r, c1: c, r2: nr, c2: nc, color:
PALETTE[result.length % PALETTE.length] };
            used[r][c] = used[nr][nc] = true;
            usedTypes.add(key);
            result.push(pair);

            if (recordTrace && trace.length < 900) {
                 trace.push({
                     id, parentId, depth, type: 'try',
                     label: key,
                     reason: `Placed domino ${key} at (${r},${c})–
(${nr},${nc}).`,
                     pair
                 });
            }

            if (visit(id, depth + 1)) return true;
            if (timedOut) return false;

            result.pop();
            usedTypes.delete(key);
            used[r][c] = used[nr][nc] = false;
            backtracks++;

            if (recordTrace && trace.length < 900) {
                trace.push({
                    id, parentId, depth, type: 'backtrack',
                    label: key,
                    reason: `Backtracked: removed domino ${key} from
(${r},${c})–(${nr},${nc}).`
                });
            }
        }

        if (legalBranches === 0) {
            deadEnds++;
            if (recordTrace && trace.length < 900) {
                trace.push({
                    id: nextId++, parentId, depth, type: 'prune',
                    label: 'DEAD',
                    reason: `Dead end: cell (${r},${c}) has no legal
adjacent placement.`
                });
            }
        }
        return false;
    }

    const solved = visit(0, 1);
    return {
         result: solved ? result.slice() : [],
         timeMs: performance.now() - started,
         nodes, backtracks, pruned, deadEnds, trace, timedOut, solved
    };
}

// Optimisation Backtracking: finds the minimum-vertical-domino solution
// using the same MRV branching order, without bound pruning.
function runBacktrackingOptimization(recordTrace = false, options = {}) {
    return dominosaOptimise('backtracking', recordTrace, options);
}
