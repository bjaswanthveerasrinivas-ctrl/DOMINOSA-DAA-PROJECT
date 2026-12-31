// ==================== BRANCH & BOUND SOLVER (Member 3) ====================
function runBranchAndBound(recordTrace = false) {
    const t0 = performance.now();
    let nodes = 0, backtracks = 0, pruned = 0, timedOut = false;
    const MAX_NODES = 150000;
    const MAX_TIME_MS = 120; // Never block UI longer than 120ms
    const MAX_TRACE = 260;

    const usedCell = Array.from({ length: rows }, () => Array(cols).fill(false));
    const usedDomino = new Set();
    const result = [];
    const trace = [];
    let nextNodeId = 1;

    function getValidNeighbors(r, c) {
        const list = [];
        for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !usedCell[nr][nc]) {
                const key = pairKey(grid[r][c], grid[nr][nc]);
                if (!usedDomino.has(key)) list.push([nr, nc, key]);
            }
        }
        return list;
    }

    function solve(parentId, depth) {
        if (nodes >= MAX_NODES || (nodes % 64 === 0 && performance.now() - t0 > MAX_TIME_MS)) {
            timedOut = true;
            return false;
        }
        nodes++;

        let bestCell = null, bestChoices = null;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!usedCell[r][c]) {
                    const choices = getValidNeighbors(r, c);
                    if (choices.length === 0) {
                        pruned++;
                        if (recordTrace && trace.length < MAX_TRACE) {
                            trace.push({ id: nextNodeId++, parentId, depth, type: "prune", label: "✕" });
                        }
                        return false;
                    }
                    if (!bestChoices || choices.length < bestChoices.length) {
                        bestCell = [r, c];
                        bestChoices = choices;
                        if (bestChoices.length === 1) break;
                    }
                }
            }
            if (bestChoices && bestChoices.length === 1) break;
        }

        if (!bestCell) return true;

        const [r, c] = bestCell;
        for (const [nr, nc, key] of bestChoices) {
            const a = grid[r][c], b = grid[nr][nc];
            const pair = { r1: r, c1: c, r2: nr, c2: nc, color: PALETTE[result.length % PALETTE.length] };
            const nodeId = nextNodeId++;

            usedCell[r][c] = usedCell[nr][nc] = true;
            usedDomino.add(key);
            result.push(pair);

            if (recordTrace && trace.length < MAX_TRACE) {
                trace.push({ id: nodeId, parentId, depth, type: "try", label: `${a}|${b}`, pair });
            }

            if (solve(nodeId, depth + 1)) return true;
            if (timedOut) return false;

            result.pop();
            usedDomino.delete(key);
            usedCell[r][c] = usedCell[nr][nc] = false;
            backtracks++;

            if (recordTrace && trace.length < MAX_TRACE) {
                trace.push({ id: nodeId, parentId, depth, type: "backtrack", label: `${a}|${b}` });
            }
        }
        return false;
    }

    solve(0, 1);
    return { result, timeMs: performance.now() - t0, nodes, backtracks, pruned, trace, timedOut };
}
