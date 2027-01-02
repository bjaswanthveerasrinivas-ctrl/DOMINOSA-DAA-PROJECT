function runBruteForce(recordTrace = false, options = {}) {
    const started = performance.now();
    const nodeLimit = options.nodeLimit ?? 100000;
    const timeLimit = options.timeLimitMs ?? 350;
    const used = Array.from({ length: rows }, () =>
Array(cols).fill(false));
    const current = [], trace = [];
    let nodes = 0, completeCandidates = 0, backtracks = 0, timedOut = false,
answer = null, nextId = 1;

    function visit(parentId, depth) {
        if (++nodes > nodeLimit || performance.now() - started > timeLimit)
{
            timedOut = true;
            return false;
        }
        let idx = 0;
        while (idx < rows * cols && used[Math.floor(idx / cols)][idx %
cols]) idx++;
        if (idx === rows * cols) {
            completeCandidates++;
            const keys = current.map(p => pairKey(grid[p.r1][p.c1],
grid[p.r2][p.c2]));
            if (new Set(keys).size === keys.length) {
                answer = current.map(p => ({ ...p }));
                return true;
            }
            if (recordTrace && trace.length < 900) {
                trace.push({
                    id: nextId++, parentId, depth, type: 'prune',
                    label: 'REJ',
                    reason: 'Complete tiling rejected at leaf: duplicate domino type.'
                });
            }
            return false;
        }

        const r = Math.floor(idx / cols), c = idx % cols;
        for (const [nr, nc] of [[r, c + 1], [r + 1, c]]) {
            if (nr >= rows || nc >= cols || used[nr][nc]) continue;
            const id = nextId++;
            const pair = { r1: r, c1: c, r2: nr, c2: nc, color:
PALETTE[current.length % PALETTE.length] };
            used[r][c] = used[nr][nc] = true;
            current.push(pair);

            if (recordTrace && trace.length < 900) {
                trace.push({
                    id, parentId, depth, type: 'try',
                    label: `${grid[r][c]}|${grid[nr][nc]}`,
                    reason: `Tried geometric pair
${grid[r][c]}|${grid[nr][nc]} at (${r},${c})–(${nr},${nc}).`,
                    pair
                });
            }

            if (visit(id, depth + 1)) return true;
            if (timedOut) return false;

            current.pop();
            used[r][c] = used[nr][nc] = false;
            backtracks++;

            if (recordTrace && trace.length < 900) {
                trace.push({
                    id, parentId, depth, type: 'backtrack',
                    label: 'REJ',
                    reason: 'Candidate branch rejected; trying next geometric tiling.'
                });
            }
        }
        return false;
    }

    const solved = visit(0, 1);
    return {
        result: answer || [],
        timeMs: performance.now() - started,
        nodes, backtracks, pruned: 0, completeCandidates, trace, timedOut,
solved
       };
}
