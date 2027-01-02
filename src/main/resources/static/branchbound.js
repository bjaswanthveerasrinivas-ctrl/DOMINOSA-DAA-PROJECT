function runBranchAndBound(recordTrace = false, options = {}) {
    return dominosaOptimise('branchbound', recordTrace, options);
}

function dominosaOptimise(mode, recordTrace = false, options = {}) {
    const started = performance.now();
    const nodeLimit = options.nodeLimit ?? 250000;
    const timeLimit = options.timeLimitMs ?? 700;
    const used = Array.from({ length: rows }, () =>
Array(cols).fill(false));
    const usedTypes = new Set(), current = [], trace = [];
    let best = null, bestCost = Infinity, nodes = 0, backtracks = 0, pruned
= 0, infeasible = 0, nextId = 1, timedOut = false;

    function choicesAt(r, c) {
        const out = [];
        // Try horizontal neighbours before vertical neighbours in both
        for (const [nr, nc] of [[r, c + 1], [r, c - 1], [r + 1, c], [r - 1,
c]]) {
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols ||
used[nr][nc]) continue;
            const key = pairKey(grid[r][c], grid[nr][nc]);
            if (!usedTypes.has(key)) out.push({ nr, nc, key, vertical: nc
=== c });
        }
        return out;
    }

    function visit(parentId, depth, verticalCount) {
        if (++nodes > nodeLimit || performance.now() - started > timeLimit)
{
            timedOut = true;
            return;
       }

        // Valid lower bound: already committed vertical placements.
        const lowerBound = verticalCount;
        if (mode === 'branchbound' && lowerBound >= bestCost) {
            pruned++;
            if (recordTrace && trace.length < 900) {
                trace.push({
                    id: nextId++, parentId, depth, type: 'prune',
                    label: `LB≥${bestCost}`,
                    reason: `Bound pruned: LB (${lowerBound}) ≥ best
incumbent (${bestCost}).`
                });
            }
            return;
        }

       // Shared MRV branching order for both optimisation variants.
       let chosen = null, candidate = null, min = Infinity;
       for (let r = 0; r < rows; r++) {
           for (let c = 0; c < cols; c++) {
               if (!used[r][c]) {
                   const opts = choicesAt(r, c);
                   if (opts.length === 0) {
                           infeasible++;
                           if (recordTrace && trace.length < 900) {
                               trace.push({
                                   id: nextId++, parentId, depth, type:
'prune',
                                label: 'DEAD',
                                reason: `Infeasible dead end: cell
(${r},${c}) has no legal neighbour.`
                            });
                        }
                        return;
                    }
                    if (opts.length < min) {
                        min = opts.length;
                        chosen = [r, c];
                        candidate = opts;
                    }
                }
            }
        }

           if (!chosen) {
               if (verticalCount < bestCost) {
                   bestCost = verticalCount;
                   best = current.map(p => ({ ...p }));
               }
               return;
           }

        const [r, c] = chosen;
        for (const opt of candidate) {
            const { nr, nc, key, vertical } = opt;
            const id = nextId++;
            const pair = { r1: r, c1: c, r2: nr, c2: nc, color:
PALETTE[current.length % PALETTE.length] };
            used[r][c] = used[nr][nc] = true;
            usedTypes.add(key);
            current.push(pair);

            if (recordTrace && trace.length < 900) {
                trace.push({
                    id, parentId, depth, type: 'try',
                    label: key,
                    reason: `Placed ${vertical ? 'vertical' : 'horizontal'}
domino ${key} (vertical count = ${verticalCount + (vertical ? 1 : 0)}).`,
                    pair
                });
            }

               visit(id, depth + 1, verticalCount + (vertical ? 1 : 0));

               current.pop();
               usedTypes.delete(key);
               used[r][c] = used[nr][nc] = false;
               backtracks++;

               if (recordTrace && trace.length < 900) {
                   trace.push({
                    id, parentId, depth, type: 'backtrack',
                    label: key,
                    reason: `Backtracked after exploring domino ${key}.`
                });
            }
            if (timedOut) return;
        }
    }

    visit(0, 1, 0);
    return {
        result: best || [],
        bestCost: best ? bestCost : undefined,
        nodes, backtracks, pruned, infeasible,
        timeMs: performance.now() - started,
        trace, timedOut,
        solved: !!best,
        optimal: !timedOut && !!best,
        objective: 'Minimise vertical dominoes'
    };
}
