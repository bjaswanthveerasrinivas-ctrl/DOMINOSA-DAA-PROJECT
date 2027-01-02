function makeBenchmarkBoard(R, C) {
    const dominoCount = (R * C) / 2;
    const m = Math.round((Math.sqrt(8 * dominoCount + 1) - 3) / 2);
    const types = [];
    for (let a = 0; a <= m; a++) {
        for (let b = a; b <= m; b++) types.push([a, b]);
    }
    // Deterministic nontrivial ordering; board remains a valid known
//Dominosa instance.
    for (let i = types.length - 1; i > 0; i--) {
        const j = (i * 7 + 3) % (i + 1);
        [types[i], types[j]] = [types[j], types[i]];
    }

    const board = Array.from({ length: R }, () => Array(C).fill(0));
    let k = 0;
    if (C % 2 === 0) {
        for (let r = 0; r < R; r++) {
             for (let c = 0; c < C; c += 2) {
                 const [a, b] = types[k++];
                 board[r][c] = a;
                 board[r][c + 1] = b;
             }
        }
        // Deterministically flip selected 2x2 blocks into vertical pairs
//so boards aren't 100% horizontal
        for (let r = 0; r + 1 < R; r += 2) {
             for (let c = 0; c + 1 < C; c += 2) {
                 if ((r + c) % 4 === 0) {
                     const tmp = board[r][c + 1];
                     board[r][c + 1] = board[r + 1][c];
                     board[r + 1][c] = tmp;
                 }
             }
        }
    } else {
        for (let r = 0; r < R; r += 2) {
            for (let c = 0; c < C; c++) {
                const [a, b] = types[k++];
                board[r][c] = a;
                board[r + 1][c] = b;
            }
        }
    }
    return board;
}

// Drop-in replacement for src/main/resources/static/benchmark.js.
// Uses the project's original solvers, app.js event handlers and CSS.
async function runBenchmarkSuite() {
    const limits = { nodeLimit: 300000, timeLimitMs: 2200 };
    const solvers = [runBruteForce, runBacktracking,
                     runBacktrackingOptimization, runBranchAndBound];
    const output = [];
    for (const R of [3, 4, 5, 6]) {
        const C = R + 1;
        const board = makeBenchmarkBoard(R, C);
        const runs = solvers.map(() => []);
        for (let round = 0; round < 29; round++) {
            // Restore the live board before giving control back to the UI.
            const saved = [rows, cols, grid];
            try {
                [rows, cols, grid] = [R, C, board];
                for (let j = 0; j < solvers.length; j++) {
                    const k = (round + j) % solvers.length;
                    if (runs[k].some(x => x.timedOut)) continue;
                    const result = solvers[k](false, limits);
                    if (round >= 8 || result.timedOut) runs[k].push(result);
                }
            } finally {
                [rows, cols, grid] = saved;
            }
            if (round % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
        const [bf, bt, opt, bb] = runs.map(group => {
            const capped = group.find(x => x.timedOut);
            // The original app also reads bestCost for the analysis table and CSV.
            if (capped) return {...capped, bestCost: undefined, optimal: false};
            return group.sort((a,b) => a.timeMs - b.timeMs)[10];
        });
        if (!opt.timedOut && !bb.timedOut && opt.bestCost !== bb.bestCost)
            throw new Error('Optimisation costs disagree on ' + R + 'x' + C);
        output.push({board: R + '×' + C, bf, bt, opt, bb});
    }
    return output;
}

function renderBenchmarkResults(data) {
    const body = document.getElementById('benchmark-results');
    body.replaceChildren();
    const format = x => x.timedOut ? 'CAPPED' :
        x.timeMs.toFixed(4) + ' / ' + x.nodes.toLocaleString();
    for (const row of data) {
        const tr = body.insertRow();
        for (const value of [row.board, format(row.bf), format(row.bt),
             format(row.opt), format(row.bb), row.bb.optimal ? row.bb.bestCost : '—'])
            tr.insertCell().textContent = value;
    }
    const panel = document.querySelector('#benchmark-panel .benchmark-graphs');
    panel.replaceChildren();
    for (const [title, a, b, names] of [
        ['First solution','bf','bt',['Brute force','Backtracking']],
        ['Minimum verticals','opt','bb',['Optimisation BT','Branch and Bound']]
    ]) {
        for (const field of ['timeMs','nodes']) {
            const card = document.createElement('div');
            card.className = 'benchmark-chart-card';
            const header = document.createElement('h3');
            header.textContent = title + ' · ' +
                (field === 'timeMs' ? 'Median time (ms)' : 'Visited nodes');
            const canvas = document.createElement('canvas');
            canvas.width = 660;
            canvas.height = 320;
            canvas.setAttribute('aria-label', header.textContent);
            card.append(header, canvas);
            panel.append(card);
            drawBenchmarkChart(canvas, data, field, [a,b], names);
        }
    }
    const note = document.querySelector('#benchmark-panel .benchmark-footnote');
    const savings = (a,b) => data.map(r => {
        if (r[a].timedOut || r[b].timedOut || !r[a].nodes) return r.board + ' skipped';
        return r.board + ' ' + (100*(1-r[b].nodes/r[a].nodes)).toFixed(1) + '%';
    }).join(' · ');
    note.style.whiteSpace = 'pre-line';
    note.textContent = [
        '8 warm-ups, then 21 trials per solver and size. Capped pairs are omitted from charts. A zero time can reflect browser timer precision.',
        'Nodes saved by backtracking vs brute force: ' + savings('bf','bt'),
        'Nodes saved by Branch and Bound vs optimisation BT: ' + savings('opt','bb'),
        'D = half the cell count. Including board scans, conservative time bounds are O(D × 2^D) for first-solution backtracking and O(D × 4^D) for Branch and Bound. Auxiliary space is O(D) without traces.'
    ].join('\n');
}

function drawBenchmarkChart(canvas, data, field, keys, names) {
    const ctx = canvas.getContext('2d');
    const colors = ['#fbbf24','#38bdf8'];
    const complete = r => keys.every(k => !r[k].timedOut);
    const values = data.filter(complete).flatMap(r => keys.map(k => r[k][field]));
    // Logarithmic scale for positive values. Zero is explicitly labelled.
    const positive = values.filter(v => v > 0);
    const low = Math.floor(Math.log10(Math.min(1,...positive))) - 1;
    const high = Math.ceil(Math.log10(Math.max(1,...positive)));
    const y = v => 248 - 198 * (Math.log10(v) - low) / (high - low);
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'right';
    for (let e = low; e <= high; e++) {
        const v = 10 ** e;
        ctx.fillStyle = '#40536b';
        ctx.fillRect(82,y(v),560,1);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(e < -3 ? '1e'+e : String(+v.toPrecision(3)),74,y(v)+5);
    }
    ctx.textAlign = 'center';
    data.forEach((r,i) => {
        const center = 152 + i*140;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(r.board,center,272);
        if (!complete(r)) return ctx.fillText('CAPPED',center,220);
        keys.forEach((k,j) => {
            const v = r[k][field], x = center + (j ? 33 : -33);
            const top = v > 0 ? y(v) : 248;
            ctx.fillStyle = colors[j];
            ctx.fillRect(x-19,top,38,248-top);
            ctx.fillText(String(+v.toPrecision(4)),x,top-7,63);
        });
    });
    names.forEach((name,i) => {
        ctx.fillStyle = colors[i];
        ctx.fillText(name,170+310*i,23);
    });
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Board size   ·   logarithmic vertical scale',330,305);
}
