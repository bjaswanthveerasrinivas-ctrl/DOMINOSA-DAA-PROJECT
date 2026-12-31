const PALETTE = [
    "#4f46e5", "#0891b2", "#059669", "#d97706", "#db2777",
    "#7c3aed", "#2563eb", "#0d9488", "#ea580c", "#e11d48",
    "#6366f1", "#0284c7", "#16a34a", "#ca8a04", "#9333ea"
];

let config = {
    rows: 4,
    difficulty: "medium",
    algorithm: "backtracking",
    speed: 3
};

const SPEED_MAP = {
    1: { label: "Very Slow", ms: 260 },
    2: { label: "Slow", ms: 160 },
    3: { label: "Medium", ms: 85 },
    4: { label: "Fast", ms: 35 },
    5: { label: "Turbo", ms: 10 }
};

const ALGO_META = {
    backtracking: {
        name: "Backtracking",
        desc: "DFS search with feasibility checks and rollback on dead ends.",
        time: "O(2^N)",
        space: "O(N)"
    },
    branchbound: {
        name: "Branch & Bound",
        desc: "Most-constrained cell first with forward-checking bound pruning.",
        time: "O(b^d) pruned",
        space: "O(N)"
    }
};

let rows = 4, cols = 5, maxVal = 3;
let grid = [];
let solutionPairs = [];
let userPairs = [];
let historyStack = [];
let selectedCell = null;
let timerInterval = null;
let seconds = 0;
let hintsLeft = 3;
let isSolving = false;
let solveRunId = 0; // Cancels any active solver animation immediately

// Cached DOM elements for zero-lag updates on large grids
let cellEls = [];
let trackerChips = new Map();

const views = {
    home: document.getElementById("view-home"),
    guide: document.getElementById("view-guide"),
    setup: document.getElementById("view-setup"),
    game: document.getElementById("view-game")
};

const boardEl = document.getElementById("dominosa-board");
const trackerEl = document.getElementById("domino-tracker");
const timerEl = document.getElementById("timer");
const pairCountEl = document.getElementById("pair-count");
const statusBadge = document.getElementById("status-badge");
const dupWarning = document.getElementById("duplicate-warning");
const progressFill = document.getElementById("progress-fill");
const hintCountEl = document.getElementById("hint-count");
const winModal = document.getElementById("win-modal");
const exitModal = document.getElementById("exit-modal");

// State-Space Tree DOM
const treeSvg = document.getElementById("state-tree-svg");
const treeViewport = document.getElementById("tree-viewport");
const treeEmpty = document.getElementById("tree-empty");
const treeStepBadge = document.getElementById("tree-step-badge");

function cancelSolver() {
    solveRunId++;
    isSolving = false;
}

// ==================== FLOATING BACKGROUND ====================
function initFloatingDominoes() {
    const container = document.getElementById("floating-dominoes");
    for (let i = 0; i < 14; i++) {
        const el = document.createElement("div");
        el.className = "bg-domino";
        el.innerHTML = `<span>${Math.floor(Math.random() * 6)}</span><span>${Math.floor(Math.random() * 6)}</span>`;
        el.style.left = `${Math.random() * 96}%`;
        el.style.animationDuration = `${14 + Math.random() * 14}s`;
        el.style.animationDelay = `${-Math.random() * 20}s`;
        container.appendChild(el);
    }
}

// ==================== VIEW NAVIGATION ====================
function showView(name) {
    Object.values(views).forEach(v => v.classList.remove("active"));
    views[name].classList.add("active");
    if (name !== "game") {
        cancelSolver();
        clearInterval(timerInterval);
        document.body.classList.remove("perf-mode");
    }
}

document.querySelectorAll("[data-nav]").forEach(btn => {
    btn.addEventListener("click", () => showView(btn.dataset.nav));
});
document.getElementById("btn-home-start").addEventListener("click", () => showView("setup"));
document.getElementById("btn-home-guide").addEventListener("click", () => showView("guide"));
document.getElementById("btn-guide-play").addEventListener("click", () => showView("setup"));
document.getElementById("btn-home-exit").addEventListener("click", () => exitModal.classList.add("show"));
document.getElementById("btn-exit-stay").addEventListener("click", () => exitModal.classList.remove("show"));
document.getElementById("btn-exit-confirm").addEventListener("click", () => {
    window.close();
    document.body.innerHTML = `<div style="min-height:100vh;display:grid;place-items:center;text-align:center;color:#f8fafc;font-family:Inter,sans-serif;"><div><h1 style="margin-bottom:10px;">Thanks for Playing Dominosa!</h1><p style="color:#94a3b8;margin-bottom:18px;">You can now close this browser tab.</p><button onclick="location.reload()" style="padding:12px 24px;border:none;border-radius:10px;background:#6366f1;color:#fff;font-weight:600;cursor:pointer;">Reopen Game</button></div></div>`;
});

// ==================== SETUP PAGE (PRESETS + CUSTOM UP TO 25x26) ====================
const customPanel = document.getElementById("custom-size-panel");
const customSlider = document.getElementById("custom-rows-slider");
const customRowsVal = document.getElementById("custom-rows-val");
const customPreviewBadge = document.getElementById("custom-preview-badge");

function updateCustomPreview(r) {
    const c = r + 1;
    const dominoes = (r * c) / 2;
    customRowsVal.textContent = r;
    customPreviewBadge.textContent = `${r} × ${c} • ${dominoes} Dominoes • Max ${r - 1}`;
}

customSlider.addEventListener("input", () => {
    const r = parseInt(customSlider.value, 10);
    config.rows = r;
    updateCustomPreview(r);
});

document.querySelectorAll("#size-options .option-card").forEach(card => {
    card.addEventListener("click", () => {
        document.querySelectorAll("#size-options .option-card").forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        if (card.dataset.rows === "custom") {
            customPanel.style.display = "flex";
            config.rows = parseInt(customSlider.value, 10);
            updateCustomPreview(config.rows);
        } else {
            customPanel.style.display = "none";
            config.rows = parseInt(card.dataset.rows, 10);
        }
    });
});

document.querySelectorAll("#diff-options .option-card").forEach(card => {
    card.addEventListener("click", () => {
        document.querySelectorAll("#diff-options .option-card").forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        config.difficulty = card.dataset.diff;
    });
});

document.getElementById("btn-launch-game").addEventListener("click", () => {
    startNewGame();
    showView("game");
});

// ==================== DAA SOLVER TABS & SPEED ====================
function updateAlgoMetaUI() {
    const meta = ALGO_META[config.algorithm];
    document.getElementById("active-algo-tag").textContent = meta.name;
    document.getElementById("algo-desc").textContent = meta.desc;
    document.getElementById("stat-complexity").textContent = meta.time;
    document.getElementById("stat-space").textContent = meta.space;
}

// Always allow switching algorithms immediately
document.querySelectorAll("#solver-algo-tabs .algo-tab").forEach(tab => {
    tab.addEventListener("click", () => {
        cancelSolver();
        document.querySelectorAll("#solver-algo-tabs .algo-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        config.algorithm = tab.dataset.algo;
        resetStats();
        updateStatus("Ready", "#38bdf8");
    });
});

document.getElementById("solver-speed").addEventListener("input", (e) => {
    config.speed = parseInt(e.target.value, 10);
    document.getElementById("speed-label").textContent = SPEED_MAP[config.speed].label;
});

// ==================== FAST RANDOM TILING (SUPPORTS UP TO 25x26) ====================
function pairKey(a, b) {
    return a <= b ? `${a}-${b}` : `${b}-${a}`;
}

function generateRandomTiling(R, C) {
    const partner = Array.from({ length: R }, () => Array(C).fill(null));
    if (C % 2 === 0) {
        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c += 2) {
                partner[r][c] = [r, c + 1];
                partner[r][c + 1] = [r, c];
            }
        }
    } else {
        for (let r = 0; r < R; r += 2) {
            for (let c = 0; c < C; c++) {
                partner[r][c] = [r + 1, c];
                partner[r + 1][c] = [r, c];
            }
        }
    }

    const flips = R * C * 6;
    for (let i = 0; i < flips; i++) {
        const r = Math.floor(Math.random() * (R - 1));
        const c = Math.floor(Math.random() * (C - 1));
        const p00 = partner[r][c];
        const p10 = partner[r + 1][c];
        const p01 = partner[r][c + 1];

        if (p00[0] === r && p00[1] === c + 1 && p10[0] === r + 1 && p10[1] === c + 1) {
            partner[r][c] = [r + 1, c];
            partner[r + 1][c] = [r, c];
            partner[r][c + 1] = [r + 1, c + 1];
            partner[r + 1][c + 1] = [r, c + 1];
        } else if (p00[0] === r + 1 && p00[1] === c && p01[0] === r + 1 && p01[1] === c + 1) {
            partner[r][c] = [r, c + 1];
            partner[r][c + 1] = [r, c];
            partner[r + 1][c] = [r + 1, c + 1];
            partner[r + 1][c + 1] = [r + 1, c];
        }
    }

    const pairs = [];
    const seen = Array.from({ length: R }, () => Array(C).fill(false));
    for (let r = 0; r < R; r++) {
        for (let c = 0; c < C; c++) {
            if (!seen[r][c]) {
                const [nr, nc] = partner[r][c];
                seen[r][c] = seen[nr][nc] = true;
                pairs.push({ r1: r, c1: c, r2: nr, c2: nc });
            }
        }
    }
    return pairs;
}

// Build DOM elements ONCE per game for zero-lag clicks
function buildBoardDOM() {
    const tileSize = rows >= 18 ? 30 : rows >= 12 ? 34 : rows >= 9 ? 40 : rows >= 8 ? 44 : rows >= 7 ? 48 : rows >= 6 ? 54 : 60;
    const fontSize = rows >= 18 ? "0.78rem" : rows >= 12 ? "0.9rem" : rows >= 8 ? "1.05rem" : rows >= 7 ? "1.2rem" : "1.4rem";

    boardEl.style.gridTemplateColumns = `repeat(${cols}, ${tileSize}px)`;
    boardEl.innerHTML = "";
    cellEls = Array.from({ length: rows }, () => Array(cols));

    const frag = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = document.createElement("div");
            cell.className = "cell";
            cell.style.width = `${tileSize}px`;
            cell.style.height = `${tileSize}px`;
            cell.style.fontSize = fontSize;
            cell.textContent = grid[r][c];
            cell.addEventListener("click", () => handleCellClick(r, c));
            cellEls[r][c] = cell;
            frag.appendChild(cell);
        }
    }
    boardEl.appendChild(frag);
}

function buildTrackerDOM() {
    trackerEl.innerHTML = "";
    trackerChips.clear();
    const frag = document.createDocumentFragment();

    for (let i = 0; i <= maxVal; i++) {
        for (let j = i; j <= maxVal; j++) {
            const k = `${i}-${j}`;
            const chip = document.createElement("div");
            chip.className = "domino-chip";
            chip.innerHTML = `<span>${i}</span><span style="opacity:.4">|</span><span>${j}</span>`;
            trackerChips.set(k, chip);
            frag.appendChild(chip);
        }
    }
    trackerEl.appendChild(frag);
}

function startNewGame() {
    cancelSolver();
    winModal.classList.remove("show");

    rows = config.rows;
    cols = rows + 1;
    maxVal = rows - 1;
    hintsLeft = config.difficulty === "easy" ? 5 : config.difficulty === "medium" ? 3 : 1;

    document.body.classList.toggle("perf-mode", rows >= 12);

    document.getElementById("game-size-badge").textContent = `${rows} × ${cols}`;
    document.getElementById("game-diff-badge").textContent =
        config.difficulty.charAt(0).toUpperCase() + config.difficulty.slice(1);
    hintCountEl.textContent = hintsLeft;

    const pairs = generateRandomTiling(rows, cols);

    const dominoSet = [];
    for (let i = 0; i <= maxVal; i++) {
        for (let j = i; j <= maxVal; j++) dominoSet.push([i, j]);
    }
    dominoSet.sort(() => Math.random() - 0.5);

    grid = Array.from({ length: rows }, () => Array(cols).fill(0));
    solutionPairs = pairs.map((p, i) => {
        const [a, b] = dominoSet[i];
        const flip = Math.random() > 0.5;
        grid[p.r1][p.c1] = flip ? b : a;
        grid[p.r2][p.c2] = flip ? a : b;
        return { ...p, color: PALETTE[i % PALETTE.length] };
    });

    userPairs = [];
    historyStack = [];
    selectedCell = null;

    buildBoardDOM();
    buildTrackerDOM();

    resetStats();
    resetStateTree();
    resetTimer();
    updateStatus("Playing", "#94a3b8");
    renderAll();
}

function resetStats() {
    document.getElementById("stat-time").textContent = "0.000 ms";
    document.getElementById("stat-nodes").textContent = "0";
    document.getElementById("stat-backtracks").textContent = "0";
    document.getElementById("stat-pruned").textContent = "0";
    updateAlgoMetaUI();
}

function renderAll(lightweight = false) {
    renderBoard();
    const total = (rows * cols) / 2;
    pairCountEl.textContent = `${userPairs.length} / ${total}`;
    progressFill.style.width = `${(userPairs.length / total) * 100}%`;
    if (!lightweight) {
        renderTracker();
        if (!isSolving) renderManualStateTree();
        checkWin();
    }
}

function renderBoard() {
    const pairMap = new Map();
    const keyCounts = new Map();

    userPairs.forEach((p, idx) => {
        const k = pairKey(grid[p.r1][p.c1], grid[p.r2][p.c2]);
        keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
        pairMap.set(`${p.r1},${p.c1}`, { p, idx, isFirst: true });
        pairMap.set(`${p.r2},${p.c2}`, { p, idx, isFirst: false });
    });

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = cellEls[r][c];
            cell.className = "cell";
            cell.style.background = "";

            const isPaired = pairMap.has(`${r},${c}`);

            if (selectedCell && selectedCell.r === r && selectedCell.c === c) {
                cell.classList.add("selected");
            } else if (
                config.difficulty === "easy" &&
                selectedCell &&
                !isPaired &&
                Math.abs(selectedCell.r - r) + Math.abs(selectedCell.c - c) === 1
            ) {
                cell.classList.add("neighbor-hint");
            }

            if (isPaired) {
                const { p, isFirst } = pairMap.get(`${r},${c}`);
                cell.classList.add("paired");
                cell.style.background = p.color;

                if (p.r1 === p.r2) {
                    cell.classList.add(isFirst ? (p.c1 < p.c2 ? "pair-right" : "pair-left") : (p.c2 < p.c1 ? "pair-right" : "pair-left"));
                } else {
                    cell.classList.add(isFirst ? (p.r1 < p.r2 ? "pair-down" : "pair-up") : (p.r2 < p.r1 ? "pair-down" : "pair-up"));
                }

                const k = pairKey(grid[p.r1][p.c1], grid[p.r2][p.c2]);
                if (config.difficulty !== "hard" && keyCounts.get(k) > 1) {
                    cell.classList.add("duplicate");
                }
            }
        }
    }
}

function renderTracker() {
    const counts = new Map();
    userPairs.forEach(p => {
        const k = pairKey(grid[p.r1][p.c1], grid[p.r2][p.c2]);
        counts.set(k, (counts.get(k) || 0) + 1);
    });

    let hasDup = false;
    trackerChips.forEach((chip, k) => {
        const count = counts.get(k) || 0;
        chip.className = "domino-chip";
        if (count === 1) chip.classList.add("used");
        else if (count > 1) {
            chip.classList.add("duplicate");
            hasDup = true;
        }
    });
    dupWarning.style.display = hasDup ? "inline-block" : "none";
}

function handleCellClick(r, c) {
    if (isSolving) return;

    const existingIdx = userPairs.findIndex(
        p => (p.r1 === r && p.c1 === c) || (p.r2 === r && p.c2 === c)
    );
    if (existingIdx !== -1) {
        historyStack.push(JSON.parse(JSON.stringify(userPairs)));
        userPairs.splice(existingIdx, 1);
        selectedCell = null;
        renderAll();
        return;
    }

    if (selectedCell && selectedCell.r === r && selectedCell.c === c) {
        selectedCell = null;
        renderBoard();
        renderManualStateTree();
        return;
    }

    if (!selectedCell) {
        selectedCell = { r, c };
        renderBoard();
        renderManualStateTree();
        return;
    }

    const dist = Math.abs(selectedCell.r - r) + Math.abs(selectedCell.c - c);
    if (dist === 1) {
        historyStack.push(JSON.parse(JSON.stringify(userPairs)));
        userPairs.push({
            r1: selectedCell.r, c1: selectedCell.c,
            r2: r, c2: c,
            color: PALETTE[userPairs.length % PALETTE.length]
        });
        selectedCell = null;
        renderAll();
    } else {
        selectedCell = { r, c };
        renderBoard();
        renderManualStateTree();
    }
}

function updateStatus(text, color) {
    statusBadge.textContent = text;
    statusBadge.style.color = color;
}

function resetTimer() {
    clearInterval(timerInterval);
    seconds = 0;
    timerEl.textContent = "00:00";
    timerInterval = setInterval(() => {
        seconds++;
        const m = String(Math.floor(seconds / 60)).padStart(2, "0");
        const s = String(seconds % 60).padStart(2, "0");
        timerEl.textContent = `${m}:${s}`;
    }, 1000);
}

// ==================== LIVE STATE-SPACE TREE (MANUAL POSSIBILITIES + SOLVER) ====================
let treeNodes = new Map();
let depthCounts = new Map();

function resetStateTree() {
    treeNodes.clear();
    depthCounts.clear();
    treeSvg.innerHTML = "";
    treeEmpty.style.display = "grid";
    treeStepBadge.textContent = "Idle";
}

function initStateTreeRoot() {
    resetStateTree();
    treeEmpty.style.display = "none";
    treeNodes.set(0, { id: 0, parentId: null, depth: 0, x: 175, y: 28, label: "ROOT", status: "valid" });
    depthCounts.set(0, 1);
    drawStateTree(0);
}

function renderManualStateTree() {
    if (userPairs.length === 0 && !selectedCell) {
        resetStateTree();
        return;
    }

    treeNodes.clear();
    depthCounts.clear();
    treeEmpty.style.display = "none";

    const centerX = 175;
    treeNodes.set(0, { id: 0, parentId: null, depth: 0, x: centerX, y: 28, label: "ROOT", status: "valid" });

    const pairedCells = new Set();
    const keyCounts = new Map();
    userPairs.forEach(p => {
        pairedCells.add(`${p.r1},${p.c1}`);
        pairedCells.add(`${p.r2},${p.c2}`);
        const k = pairKey(grid[p.r1][p.c1], grid[p.r2][p.c2]);
        keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
    });

    let lastId = 0;
    userPairs.forEach((p, idx) => {
        const a = grid[p.r1][p.c1];
        const b = grid[p.r2][p.c2];
        const k = pairKey(a, b);
        const id = idx + 1;
        const isDup = keyCounts.get(k) > 1;
        treeNodes.set(id, {
            id,
            parentId: lastId,
            depth: id,
            x: centerX,
            y: 28 + id * 52,
            label: `${a}|${b}`,
            status: isDup ? "backtrack" : "valid"
        });
        lastId = id;
    });

    let focusId = lastId;
    if (selectedCell) {
        const { r, c } = selectedCell;
        const val = grid[r][c];
        const selId = lastId + 1;
        const selY = 28 + selId * 52;

        treeNodes.set(selId, {
            id: selId,
            parentId: lastId,
            depth: selId,
            x: centerX,
            y: selY,
            label: `[${val}]`,
            status: "exploring"
        });
        focusId = selId;

        const dirs = [[-1, 0, "↑"], [0, 1, "→"], [1, 0, "↓"], [0, -1, "←"]];
        const possibilities = [];
        for (const [dr, dc, arrow] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !pairedCells.has(`${nr},${nc}`)) {
                const nVal = grid[nr][nc];
                const k = pairKey(val, nVal);
                const alreadyUsed = (keyCounts.get(k) || 0) >= 1;
                possibilities.push({ nr, nc, nVal, arrow, alreadyUsed });
            }
        }

        if (possibilities.length === 0) {
            const deadId = selId + 1;
            treeNodes.set(deadId, {
                id: deadId,
                parentId: selId,
                depth: selId + 1,
                x: centerX,
                y: selY + 58,
                label: "DEAD",
                status: "backtrack"
            });
            focusId = deadId;
            treeStepBadge.textContent = `Node [${val}]: 0 possibilities`;
        } else {
            const spacing = 72;
            const totalW = (possibilities.length - 1) * spacing;
            const startX = Math.max(40, centerX - totalW / 2);

            possibilities.forEach((pos, i) => {
                const pid = selId + 1 + i;
                treeNodes.set(pid, {
                    id: pid,
                    parentId: selId,
                    depth: selId + 1,
                    x: startX + i * spacing,
                    y: selY + 62,
                    label: `${val}|${pos.nVal}`,
                    subLabel: pos.alreadyUsed ? `${pos.arrow} DUP` : `${pos.arrow} Pair`,
                    status: pos.alreadyUsed ? "pruned" : "exploring",
                    clickable: !pos.alreadyUsed,
                    targetR: pos.nr,
                    targetC: pos.nc
                });
                focusId = pid;
            });

            const validCount = possibilities.filter(p => !p.alreadyUsed).length;
            treeStepBadge.textContent = `Node [${val}]: ${validCount} valid / ${possibilities.length} adj`;
        }
    } else {
        treeStepBadge.textContent = `Manual: ${userPairs.length} pair${userPairs.length === 1 ? "" : "s"}`;
    }

    drawStateTree(focusId);
}

treeSvg.addEventListener("click", (e) => {
    const g = e.target.closest("g[data-tr]");
    if (!g || isSolving) return;
    const nr = parseInt(g.dataset.tr, 10);
    const nc = parseInt(g.dataset.tc, 10);
    handleCellClick(nr, nc);
});

function addOrUpdateTreeNode(ev) {
    if (ev.type === "backtrack") {
        const existing = treeNodes.get(ev.id);
        if (existing) existing.status = "backtrack";
        drawStateTree(ev.id);
        return;
    }

    const colIdx = depthCounts.get(ev.depth) || 0;
    depthCounts.set(ev.depth, colIdx + 1);

    const x = 44 + colIdx * 58;
    const y = 28 + ev.depth * 48;
    const status = ev.type === "prune" ? "pruned" : "exploring";

    treeNodes.forEach(n => { if (n.status === "exploring") n.status = "valid"; });

    treeNodes.set(ev.id, {
        id: ev.id,
        parentId: ev.parentId,
        depth: ev.depth,
        x, y,
        label: ev.label,
        status
    });
    drawStateTree(ev.id);
}

function drawStateTree(focusId) {
    let maxX = 350, maxY = 320;
    treeNodes.forEach(n => {
        if (n.x + 55 > maxX) maxX = n.x + 55;
        if (n.y + 55 > maxY) maxY = n.y + 55;
    });

    treeSvg.setAttribute("width", maxX);
    treeSvg.setAttribute("height", maxY);

    let edgesHtml = "";
    let nodesHtml = "";

    const colors = {
        exploring: "#38bdf8",
        valid: "#10b981",
        backtrack: "#ef4444",
        pruned: "#f59e0b"
    };

    treeNodes.forEach(n => {
        if (n.parentId !== null && treeNodes.has(n.parentId)) {
            const p = treeNodes.get(n.parentId);
            const midY = (p.y + n.y) / 2;
            const stroke = colors[n.status];
            const dash = (n.status === "pruned" || n.status === "exploring") ? 'stroke-dasharray="4 3"' : "";
            edgesHtml += `<path d="M ${p.x} ${p.y + 15} C ${p.x} ${midY}, ${n.x} ${midY}, ${n.x} ${n.y - 15}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-opacity="0.78" ${dash} />`;
        }
    });

    treeNodes.forEach(n => {
        const fill = colors[n.status];
        const r = n.id === 0 ? 18 : 16;
        const clickAttr = n.clickable
            ? `data-tr="${n.targetR}" data-tc="${n.targetC}" style="cursor:pointer;"`
            : "";
        const subText = n.subLabel
            ? `<text x="${n.x}" y="${n.y + 28}" text-anchor="middle" fill="${fill}" font-family="JetBrains Mono, monospace" font-size="8" font-weight="600">${n.subLabel}</text>`
            : "";

        nodesHtml += `
            <g ${clickAttr}>
                <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${fill}" fill-opacity="0.22" stroke="${fill}" stroke-width="2" />
                <text x="${n.x}" y="${n.y + 3.5}" text-anchor="middle" fill="#f8fafc" font-family="JetBrains Mono, monospace" font-size="${n.id === 0 ? 8.5 : 9}" font-weight="700">${n.label}</text>
                ${subText}
            </g>`;
    });

    treeSvg.innerHTML = edgesHtml + nodesHtml;

    const focus = treeNodes.get(focusId);
    if (focus) {
        // Instant scroll prevents smooth-scroll animation jank during fast solver steps
        treeViewport.scrollLeft = Math.max(0, focus.x - treeViewport.clientWidth / 2);
        treeViewport.scrollTop = Math.max(0, focus.y - treeViewport.clientHeight / 2);
    }
}

// ==================== VICTORY & LIVE SOLVER ====================
function showVictoryModal(solvedByAI = false, existingStats = null) {
    document.getElementById("win-summary").textContent = solvedByAI
        ? `Solved ${rows}×${cols} using ${ALGO_META[config.algorithm].name}`
        : `Completed ${rows}×${cols} (${config.difficulty.toUpperCase()}) in ${timerEl.textContent}`;

    const bt = (existingStats && config.algorithm === "backtracking") ? existingStats : runBacktracking(false);
    const bb = (existingStats && config.algorithm === "branchbound") ? existingStats : runBranchAndBound(false);

    document.getElementById("cmp-bt-time").textContent = `${bt.timeMs.toFixed(3)} ms`;
    document.getElementById("cmp-bt-nodes").textContent = bt.timedOut ? `${bt.nodes} (cap)` : bt.nodes;
    document.getElementById("cmp-bt-backtracks").textContent = bt.backtracks;

    document.getElementById("cmp-bb-time").textContent = `${bb.timeMs.toFixed(3)} ms`;
    document.getElementById("cmp-bb-nodes").textContent = bb.timedOut ? `${bb.nodes} (cap)` : bb.nodes;
    document.getElementById("cmp-bb-backtracks").textContent = `${bb.backtracks} / ${bb.pruned}`;

    winModal.classList.add("show");
}

function checkWin() {
    const total = (rows * cols) / 2;
    if (userPairs.length !== total) return;
    const seen = new Set(userPairs.map(p => pairKey(grid[p.r1][p.c1], grid[p.r2][p.c2])));
    if (seen.size === total) {
        clearInterval(timerInterval);
        updateStatus("Solved! 🎉", "#10b981");
        if (!isSolving) showVictoryModal(false);
    }
}

async function visualizeSolver() {
    cancelSolver();
    const myRunId = solveRunId;
    isSolving = true;

    userPairs = [];
    selectedCell = null;
    renderAll(true);
    updateStatus("Solving...", "#f59e0b");
    initStateTreeRoot();

    const stats = config.algorithm === "backtracking"
        ? runBacktracking(true)
        : runBranchAndBound(true);

    document.getElementById("stat-time").textContent = `${stats.timeMs.toFixed(3)} ms`;
    document.getElementById("stat-nodes").textContent = stats.timedOut ? `${stats.nodes} (cap)` : stats.nodes;
    document.getElementById("stat-backtracks").textContent = stats.backtracks;
    document.getElementById("stat-pruned").textContent = stats.pruned;

    // 1. Animate recorded search trace (fast lightweight board updates)
    for (let i = 0; i < stats.trace.length; i++) {
        if (myRunId !== solveRunId) return;
        const ev = stats.trace[i];
        treeStepBadge.textContent = `Step ${i + 1} / ${stats.trace.length}`;
        addOrUpdateTreeNode(ev);

        if (ev.type === "try") {
            userPairs.push(ev.pair);
            renderAll(true);
        } else if (ev.type === "backtrack") {
            userPairs.pop();
            renderAll(true);
        }
        await new Promise(res => setTimeout(res, SPEED_MAP[config.speed].ms));
    }

    if (myRunId !== solveRunId) return;

    // 2. Smoothly place any remaining dominoes in small batches on huge boards
    const finalPairs = stats.timedOut ? solutionPairs : stats.result;
    if (userPairs.length < finalPairs.length) {
        userPairs = [];
        const batch = rows >= 15 ? 6 : rows >= 10 ? 3 : 1;
        for (let i = 0; i < finalPairs.length; i += batch) {
            if (myRunId !== solveRunId) return;
            for (let b = 0; b < batch && i + b < finalPairs.length; b++) {
                userPairs.push(finalPairs[i + b]);
            }
            renderAll(true);
            treeStepBadge.textContent = `Placing ${userPairs.length} / ${finalPairs.length}`;
            await new Promise(res => setTimeout(res, Math.max(8, Math.floor(SPEED_MAP[config.speed].ms / 2))));
        }
    }

    if (myRunId !== solveRunId) return;

    renderTracker();
    treeNodes.forEach(n => { if (n.status === "exploring") n.status = "valid"; });
    drawStateTree(0);
    treeStepBadge.textContent = stats.timedOut
        ? `Cap reached (${stats.nodes} nodes)`
        : `Done (${stats.nodes} nodes)`;

    isSolving = false;
    updateStatus("Solved! 🎉", "#10b981");
    showVictoryModal(true, stats);
}

// ==================== GAME CONTROLS ====================
document.getElementById("btn-new-puzzle").addEventListener("click", startNewGame);
document.getElementById("btn-undo").addEventListener("click", () => {
    if (isSolving || historyStack.length === 0) return;
    userPairs = historyStack.pop();
    selectedCell = null;
    renderAll();
});
document.getElementById("btn-reset").addEventListener("click", () => {
    cancelSolver();
    historyStack.push(JSON.parse(JSON.stringify(userPairs)));
    userPairs = [];
    selectedCell = null;
    resetStateTree();
    renderAll();
    updateStatus("Playing", "#94a3b8");
});
document.getElementById("btn-hint").addEventListener("click", () => {
    if (isSolving || hintsLeft <= 0) return;
    const next = solutionPairs.find(sp =>
        !userPairs.some(up =>
            (up.r1 === sp.r1 && up.c1 === sp.c1) || (up.r2 === sp.r1 && up.c2 === sp.c1) ||
            (up.r1 === sp.r2 && up.c1 === sp.c2) || (up.r2 === sp.r2 && up.c2 === sp.c2)
        )
    );
    if (next) {
        historyStack.push(JSON.parse(JSON.stringify(userPairs)));
        userPairs.push({ ...next, color: PALETTE[userPairs.length % PALETTE.length] });
        hintsLeft--;
        hintCountEl.textContent = hintsLeft;
        renderAll();
    }
});
document.getElementById("btn-solve").addEventListener("click", visualizeSolver);

document.getElementById("btn-win-again").addEventListener("click", startNewGame);
document.getElementById("btn-win-setup").addEventListener("click", () => { winModal.classList.remove("show"); showView("setup"); });
document.getElementById("btn-win-home").addEventListener("click", () => { winModal.classList.remove("show"); showView("home"); });

initFloatingDominoes();
