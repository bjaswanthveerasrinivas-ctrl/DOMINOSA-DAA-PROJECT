// ==================== BACKTRACKING SOLVER (Member 2) ====================
function runBacktracking(recordTrace = false) {
    const t0 = performance.now();
    let nodes = 0, backtracks = 0, timedOut = false;
    const MAX_NODES = 150000;
    const MAX_TIME_MS = 120; // Never block UI longer than 120ms
    const MAX_TRACE = 260;

    const usedCell = Array.from({ length: rows }, () => Array(cols).fill(false));
    const usedDomino = new Set();
    const result = [];
    const trace = [];
    let nextNodeId = 1;

    function solve(idx, parentId, depth) {
        if (nodes >= MAX_NODES || (nodes % 256 === 0 && performance.now() - t0 > MAX_TIME_MS)) {
            timedOut = true;
            return false;
        }
        nodes++;

        while (idx < rows * cols && usedCell[Math.floor(idx / cols)][idx % cols]) idx++;
        if (idx === rows * cols) return true;

        const r = Math.floor(idx / cols), c = idx % cols;
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const nr = r + dr, nc = c + dc;
            if (nr < rows && nc < cols && !usedCell[nr][nc]) {
                const a = grid[r][c], b = grid[nr][nc];
                const key = pairKey(a, b);
                if (!usedDomino.has(key)) {
                    const pair = { r1: r, c1: c, r2: nr, c2: nc, color: PALETTE[result.length % PALETTE.length] };
                    const nodeId = nextNodeId++;

                    usedCell[r][c] = usedCell[nr][nc] = true;
                    usedDomino.add(key);
                    result.push(pair);

                    if (recordTrace && trace.length < MAX_TRACE) {
                        trace.push({ id: nodeId, parentId, depth, type: "try", label: `${a}|${b}`, pair });
                    }

                    if (solve(idx + 1, nodeId, depth + 1)) return true;
                    if (timedOut) return false;

                    result.pop();
                    usedDomino.delete(key);
                    usedCell[r][c] = usedCell[nr][nc] = false;
                    backtracks++;

                    if (recordTrace && trace.length < MAX_TRACE) {
                        trace.push({ id: nodeId, parentId, depth, type: "backtrack", label: `${a}|${b}` });
                    }
                }
            }
        }
        return false;
    }

    solve(0, 0, 1);
    return { result, timeMs: performance.now() - t0, nodes, backtracks, pruned: 0, trace, timedOut };
}
