(() => {
    const REPO_OWNER = 'nglguarino';
    const REPO_NAME = 'my-portfolio';
    const DATA_PATH = 'data/notes.json';
    const STORAGE_TOKEN_KEY = 'kms_gh_token';
    const STORAGE_DRAFT_KEY = 'kms_draft_v1';

    const state = {
        data: { updatedAt: '', collections: [], nodes: [], links: [] },
        liveSnapshot: null,
        pendingUploads: new Map(), // pdfPath -> { base64, blobUrl, fileName }
        isOwner: false,
        authMode: null, // 'github' | 'local' | null
        ghToken: '',
        defaultBranch: 'main',
        isDirty: false,
        selectedId: null,
        hoveredId: null,
        editingId: null,
        activeTab: 'note',
        filterType: 'all',
        filterCollection: 'all',
        searchQuery: ''
    };

    // DOM References
    const workspaceEl = document.getElementById('kms-workspace');
    const editorPanelEl = document.getElementById('kms-editor-panel');
    const readerPanelEl = document.getElementById('kms-reader-panel');
    const canvas = document.getElementById('kms-canvas');
    const ctx = canvas.getContext('2d');
    const emptyHintEl = document.getElementById('kms-empty-hint');

    const searchInput = document.getElementById('kms-search');
    const collectionFilterEl = document.getElementById('kms-collection-filter');
    const statsEl = document.getElementById('kms-stats');
    const syncBadgeEl = document.getElementById('kms-sync-badge');
    const publishBtn = document.getElementById('kms-publish-btn');
    const discardBtn = document.getElementById('kms-discard-btn');
    const authBtn = document.getElementById('kms-auth-btn');
    const authLabel = document.getElementById('kms-auth-label');

    // Editor DOM
    const itemForm = document.getElementById('kms-item-form');
    const organizeView = document.getElementById('kms-organize-view');
    const itemIdInput = document.getElementById('kms-item-id');
    const itemTypeInput = document.getElementById('kms-item-type');
    const titleInput = document.getElementById('kms-title');
    const paperFieldsEl = document.getElementById('kms-paper-fields');
    const authorsInput = document.getElementById('kms-authors');
    const yearInput = document.getElementById('kms-year');
    const venueInput = document.getElementById('kms-venue');
    const pdfFileInput = document.getElementById('kms-pdf-file');
    const pdfCurrentEl = document.getElementById('kms-pdf-current');
    const urlInput = document.getElementById('kms-url');
    const collectionInput = document.getElementById('kms-collection');
    const collectionsDatalist = document.getElementById('kms-collections-datalist');
    const tagsInput = document.getElementById('kms-tags');
    const contentInput = document.getElementById('kms-content');
    const wikilinkSelect = document.getElementById('kms-insert-wikilink');
    const connectionsListEl = document.getElementById('kms-connections-list');
    const saveBtn = document.getElementById('kms-save-btn');
    const resetFormBtn = document.getElementById('kms-reset-form-btn');
    const treeContainerEl = document.getElementById('kms-tree-container');

    // Reader DOM
    const readerBadgeEl = document.getElementById('kms-reader-badge');
    const readerTitleEl = document.getElementById('kms-reader-title');
    const readerMetaEl = document.getElementById('kms-reader-meta');
    const readerTagsEl = document.getElementById('kms-reader-tags');
    const readerLinksEl = document.getElementById('kms-reader-links');
    const readerContentEl = document.getElementById('kms-reader-content');
    const readerBacklinksWrap = document.getElementById('kms-reader-backlinks');
    const readerBacklinksList = document.getElementById('kms-reader-backlinks-list');
    const readerOwnerActions = document.getElementById('kms-reader-owner-actions');

    // Modal DOM
    const authModal = document.getElementById('kms-auth-modal');
    const authForm = document.getElementById('kms-auth-form');
    const tokenInput = document.getElementById('kms-token-input');
    const authMsg = document.getElementById('kms-auth-msg');
    const localDraftBtn = document.getElementById('kms-local-draft-btn');

    let currentFormPdfPath = '';

    // --- Graph Simulation State ---
    const sim = {
        nodes: [],
        edges: [],
        adjacency: new Map(),
        alpha: 1,
        rafId: null,
        width: 800,
        height: 600,
        camera: { x: 0, y: 0, k: 1 },
        dragNode: null,
        isPanning: false,
        pointerStart: { x: 0, y: 0 },
        cameraStart: { x: 0, y: 0 },
        movedDuringDown: false,
        positionsCache: new Map()
    };

    // --- Utilities ---
    const slugify = (str) =>
        str.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';

    const escapeHtml = (str = '') =>
        str.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    function extractWikilinks(text = '') {
        const matches = [];
        const regex = /\[\[([^\]]+)\]\]/g;
        let m;
        while ((m = regex.exec(text)) !== null) {
            matches.push(m[1].trim());
        }
        return matches;
    }

    function computeAllEdges(nodes, explicitLinks) {
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const byTitle = new Map(nodes.map((n) => [n.title.toLowerCase().trim(), n.id]));
        const edgeKeys = new Set();
        const result = [];

        const addEdge = (a, b) => {
            if (!a || !b || a === b || !byId.has(a) || !byId.has(b)) return;
            const key = a < b ? `${a}::${b}` : `${b}::${a}`;
            if (edgeKeys.has(key)) return;
            edgeKeys.add(key);
            result.push({ source: a, target: b });
        };

        (explicitLinks || []).forEach((l) => addEdge(l.source, l.target));

        nodes.forEach((node) => {
            extractWikilinks(node.content).forEach((refTitle) => {
                const targetId = byTitle.get(refTitle.toLowerCase());
                if (targetId) addEdge(node.id, targetId);
            });
        });

        return result;
    }

    function renderMarkdown(md = '') {
        if (!md.trim()) return '<p style="color:var(--muted);font-style:italic;">No notes added yet.</p>';

        const codeBlocks = [];
        let text = md.replace(/```([\s\S]*?)```/g, (_, code) => {
            const idx = codeBlocks.push(`<pre><code>${escapeHtml(code.trim())}</code></pre>`) - 1;
            return `\u0000CODE${idx}\u0000`;
        });

        const formatInline = (line) => {
            let s = escapeHtml(line);
            s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
            s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
            s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
            s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1 ↗</a>');
            s = s.replace(/\[\[([^\]]+)\]\]/g, (_, title) => {
                const clean = title.trim();
                return `<button type="button" class="kms-wikilink" data-wikilink="${clean}">${clean}</button>`;
            });
            return s;
        };

        const lines = text.split('\n');
        const html = [];
        let inList = false;

        const closeList = () => {
            if (inList) {
                html.push('</ul>');
                inList = false;
            }
        };

        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) {
                closeList();
                continue;
            }
            const codeMatch = line.match(/^\u0000CODE(\d+)\u0000$/);
            if (codeMatch) {
                closeList();
                html.push(codeBlocks[Number(codeMatch[1])]);
                continue;
            }
            if (line.startsWith('### ')) {
                closeList();
                html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
            } else if (line.startsWith('## ')) {
                closeList();
                html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
            } else if (line.startsWith('# ')) {
                closeList();
                html.push(`<h1>${formatInline(line.slice(2))}</h1>`);
            } else if (line.startsWith('> ')) {
                closeList();
                html.push(`<blockquote>${formatInline(line.slice(2))}</blockquote>`);
            } else if (/^[-*]\s+/.test(line)) {
                if (!inList) {
                    html.push('<ul>');
                    inList = true;
                }
                html.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
            } else {
                closeList();
                html.push(`<p>${formatInline(line)}</p>`);
            }
        }
        closeList();
        return html.join('');
    }

    // --- Layout & UI State ---
    function syncWorkspaceColumns() {
        editorPanelEl.hidden = !state.isOwner;
        const hasReader = Boolean(state.selectedId && state.data.nodes.some((n) => n.id === state.selectedId));
        readerPanelEl.hidden = !hasReader;
        readerOwnerActions.hidden = !state.isOwner;

        workspaceEl.classList.toggle('has-editor', state.isOwner);
        workspaceEl.classList.toggle('has-reader', hasReader);

        syncToolbarAuthUI();
    }

    function syncToolbarAuthUI() {
        if (state.isOwner) {
            authLabel.textContent = state.authMode === 'local' ? 'Lock (Local)' : 'Lock';
            syncBadgeEl.hidden = false;
            if (state.isDirty) {
                const uploadsCount = state.pendingUploads.size;
                syncBadgeEl.textContent = uploadsCount > 0
                    ? `Unsaved draft (${uploadsCount} PDF)`
                    : 'Unsaved draft';
                syncBadgeEl.classList.add('dirty');
                publishBtn.hidden = state.authMode !== 'github';
                discardBtn.hidden = false;
            } else {
                syncBadgeEl.textContent = state.authMode === 'local' ? 'Local mode' : 'Synced';
                syncBadgeEl.classList.remove('dirty');
                publishBtn.hidden = true;
                discardBtn.hidden = true;
            }
        } else {
            authLabel.textContent = 'Owner';
            syncBadgeEl.hidden = true;
            publishBtn.hidden = true;
            discardBtn.hidden = true;
        }
    }

    function saveDraftToStorage() {
        state.isDirty = true;
        try {
            localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(state.data));
        } catch (_) {}
        syncToolbarAuthUI();
    }

    function clearDraftStorage() {
        state.isDirty = false;
        state.pendingUploads.clear();
        localStorage.removeItem(STORAGE_DRAFT_KEY);
        syncToolbarAuthUI();
    }

    function getAllCollections() {
        const set = new Set(state.data.collections || []);
        state.data.nodes.forEach((n) => {
            if (n.collection && n.collection.trim()) set.add(n.collection.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function refreshCollectionSelectors() {
        const collections = getAllCollections();
        const prev = state.filterCollection;
        collectionFilterEl.innerHTML = `<option value="all">All collections</option>` +
            collections.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        if (collections.includes(prev)) {
            collectionFilterEl.value = prev;
        } else {
            state.filterCollection = 'all';
            collectionFilterEl.value = 'all';
        }

        collectionsDatalist.innerHTML = collections
            .map((c) => `<option value="${escapeHtml(c)}"></option>`)
            .join('');
    }

    function refreshEditorHelpers(excludeId = null) {
        const others = state.data.nodes
            .filter((n) => n.id !== excludeId)
            .sort((a, b) => a.title.localeCompare(b.title));

        wikilinkSelect.innerHTML = `<option value="">+ Link [[Node]]</option>` +
            others.map((n) => `<option value="${escapeHtml(n.title)}">${escapeHtml(n.title)}</option>`).join('');

        const connectedSet = new Set();
        if (excludeId) {
            (state.data.links || []).forEach((l) => {
                if (l.source === excludeId) connectedSet.add(l.target);
                if (l.target === excludeId) connectedSet.add(l.source);
            });
        }

        if (others.length === 0) {
            connectionsListEl.innerHTML = `<span class="kms-hint">No other nodes yet.</span>`;
        } else {
            connectionsListEl.innerHTML = others.map((n) => `
                <label class="kms-conn-item">
                    <input type="checkbox" value="${escapeHtml(n.id)}" ${connectedSet.has(n.id) ? 'checked' : ''}>
                    <i class="kms-dot ${n.type}"></i>
                    <span>${escapeHtml(n.title)}</span>
                </label>
            `).join('');
        }

        renderOrganizeTree();
    }

    function renderOrganizeTree() {
        const grouped = new Map();
        getAllCollections().forEach((c) => grouped.set(c, []));
        grouped.set('Uncategorized', []);

        state.data.nodes.forEach((n) => {
            const key = n.collection && n.collection.trim() ? n.collection.trim() : 'Uncategorized';
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(n);
        });

        const sections = [];
        for (const [col, items] of grouped.entries()) {
            if (col === 'Uncategorized' && items.length === 0) continue;
            const listMarkup = items.length === 0
                ? `<div class="kms-hint" style="padding:2px 8px;">Empty collection</div>`
                : `<ul class="kms-tree-list">${items.map((item) => `
                    <li class="kms-tree-item" data-node-id="${escapeHtml(item.id)}">
                        <span style="display:flex;align-items:center;gap:7px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                            <i class="kms-dot ${item.type}"></i>
                            <span>${escapeHtml(item.title)}</span>
                        </span>
                        <button type="button" class="kms-btn" style="padding:2px 7px;font-size:0.75rem;" data-edit-id="${escapeHtml(item.id)}">Edit</button>
                    </li>
                `).join('')}</ul>`;

            sections.push(`
                <div class="kms-tree-group">
                    <div class="kms-tree-title">${escapeHtml(col)} (${items.length})</div>
                    ${listMarkup}
                </div>
            `);
        }

        treeContainerEl.innerHTML = sections.join('') || `<p class="kms-hint">No items yet.</p>`;
    }

    // --- Filtering & Graph Rebuild ---
    function getFilteredGraph() {
        const q = state.searchQuery.trim().toLowerCase();
        const visibleNodes = state.data.nodes.filter((n) => {
            if (state.filterType !== 'all' && n.type !== state.filterType) return false;
            if (state.filterCollection !== 'all' && (n.collection || '') !== state.filterCollection) return false;
            if (!q) return true;
            const haystack = [
                n.title,
                n.authors || '',
                n.venue || '',
                n.collection || '',
                (n.tags || []).join(' '),
                n.content || ''
            ].join(' ').toLowerCase();
            return haystack.includes(q);
        });

        const visibleSet = new Set(visibleNodes.map((n) => n.id));
        const allEdges = computeAllEdges(state.data.nodes, state.data.links);
        const visibleEdges = allEdges.filter((e) => visibleSet.has(e.source) && visibleSet.has(e.target));

        return { visibleNodes, visibleEdges, allEdges };
    }

    function rebuildSimulation(resetCamera = false) {
        sim.nodes.forEach((sn) => {
            sim.positionsCache.set(sn.id, { x: sn.x, y: sn.y });
        });

        const { visibleNodes, visibleEdges } = getFilteredGraph();
        emptyHintEl.hidden = visibleNodes.length > 0;

        const papersCount = visibleNodes.filter((n) => n.type === 'paper').length;
        const notesCount = visibleNodes.filter((n) => n.type === 'note').length;
        statsEl.textContent = `${papersCount} paper${papersCount === 1 ? '' : 's'} · ${notesCount} note${notesCount === 1 ? '' : 's'} · ${visibleEdges.length} link${visibleEdges.length === 1 ? '' : 's'}`;

        const degreeMap = new Map(visibleNodes.map((n) => [n.id, 0]));
        visibleEdges.forEach((e) => {
            degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
            degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
        });

        const count = visibleNodes.length || 1;
        const radiusSpread = Math.min(sim.width, sim.height) * 0.27;

        sim.nodes = visibleNodes.map((n, i) => {
            const cached = sim.positionsCache.get(n.id);
            const angle = (2 * Math.PI * i) / count;
            const deg = degreeMap.get(n.id) || 0;
            return {
                id: n.id,
                data: n,
                degree: deg,
                r: (n.type === 'paper' ? 8.5 : 7.5) + Math.min(deg * 1.3, 6),
                x: cached ? cached.x : Math.cos(angle) * radiusSpread + (Math.random() - 0.5) * 20,
                y: cached ? cached.y : Math.sin(angle) * radiusSpread + (Math.random() - 0.5) * 20,
                vx: 0,
                vy: 0
            };
        });

        const nodeById = new Map(sim.nodes.map((n) => [n.id, n]));
        sim.edges = visibleEdges
            .map((e) => ({ source: nodeById.get(e.source), target: nodeById.get(e.target) }))
            .filter((e) => e.source && e.target);

        sim.adjacency.clear();
        sim.nodes.forEach((n) => sim.adjacency.set(n.id, new Set([n.id])));
        sim.edges.forEach((e) => {
            sim.adjacency.get(e.source.id).add(e.target.id);
            sim.adjacency.get(e.target.id).add(e.source.id);
        });

        if (resetCamera) {
            sim.camera = { x: 0, y: 0, k: 1 };
        }

        wakeSimulation(0.9);
    }

    function wakeSimulation(alpha = 0.6) {
        sim.alpha = Math.max(sim.alpha, alpha);
        if (!sim.rafId) {
            sim.rafId = requestAnimationFrame(tickSimulation);
        }
    }

    function stepPhysics() {
        const nodes = sim.nodes;
        const edges = sim.edges;
        const n = nodes.length;
        if (n === 0) return;

        // Repulsion
        const repulsion = 4400;
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const a = nodes[i];
                const b = nodes[j];
                let dx = b.x - a.x;
                let dy = b.y - a.y;
                let distSq = dx * dx + dy * dy;
                if (distSq < 1) {
                    dx = (Math.random() - 0.5) * 2;
                    dy = (Math.random() - 0.5) * 2;
                    distSq = 4;
                }
                const dist = Math.sqrt(distSq);
                const force = (repulsion * sim.alpha) / distSq;
                const fx = (dx / dist) * force;
                const fy = (dy / dist) * force;
                a.vx -= fx;
                a.vy -= fy;
                b.vx += fx;
                b.vy += fy;
            }
        }

        // Spring attraction along edges
        const targetLength = 155;
        const springK = 0.045 * sim.alpha;
        for (const e of edges) {
            const dx = e.target.x - e.source.x;
            const dy = e.target.y - e.source.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const disp = (dist - targetLength) * springK;
            const fx = (dx / dist) * disp;
            const fy = (dy / dist) * disp;
            e.source.vx += fx;
            e.source.vy += fy;
            e.target.vx -= fx;
            e.target.vy -= fy;
        }

        // Gentle centering gravity
        const gravity = 0.012 * sim.alpha;
        for (const node of nodes) {
            if (node === sim.dragNode) {
                node.vx = 0;
                node.vy = 0;
                continue;
            }
            node.vx -= node.x * gravity;
            node.vy -= node.y * gravity;
            node.vx *= 0.78;
            node.vy *= 0.78;
            node.x += node.vx;
            node.y += node.vy;
        }
    }

    function drawGraph() {
        const dpr = window.devicePixelRatio || 1;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, sim.width, sim.height);

        const styles = getComputedStyle(document.documentElement);
        const edgeColor = styles.getPropertyValue('--graph-edge').trim() || 'rgba(130,130,140,0.3)';
        const edgeActiveColor = styles.getPropertyValue('--graph-edge-active').trim() || '#6C63FF';
        const paperColor = styles.getPropertyValue('--node-paper').trim() || '#6C63FF';
        const noteColor = styles.getPropertyValue('--node-note').trim() || '#18181b';
        const headingColor = styles.getPropertyValue('--heading').trim() || '#000000';
        const bgColor = styles.getPropertyValue('--graph-bg').trim() || '#ffffff';
        const accentSoft = styles.getPropertyValue('--accent-soft').trim() || 'rgba(108,99,255,0.2)';

        ctx.translate(sim.width / 2 + sim.camera.x, sim.height / 2 + sim.camera.y);
        ctx.scale(sim.camera.k, sim.camera.k);

        const focusId = state.hoveredId || state.selectedId;
        const focusNeighbors = focusId && sim.adjacency.has(focusId) ? sim.adjacency.get(focusId) : null;

        // Draw Edges
        for (const e of sim.edges) {
            const isHighlighted = focusId && (e.source.id === focusId || e.target.id === focusId);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(e.source.x, e.source.y);
            ctx.lineTo(e.target.x, e.target.y);
            ctx.strokeStyle = isHighlighted ? edgeActiveColor : edgeColor;
            ctx.lineWidth = (isHighlighted ? 1.8 : 1.1) / Math.sqrt(sim.camera.k);
            if (focusNeighbors && !isHighlighted) {
                ctx.globalAlpha = 0.22;
            }
            ctx.stroke();
            ctx.restore();
        }

        // Draw Nodes & Labels
        ctx.font = `600 ${12 / Math.pow(sim.camera.k, 0.25)}px "Nunito Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        for (const node of sim.nodes) {
            const isSelected = node.id === state.selectedId;
            const isHovered = node.id === state.hoveredId;
            const isDimmed = focusNeighbors && !focusNeighbors.has(node.id);

            ctx.save();
            if (isDimmed) ctx.globalAlpha = 0.22;

            // Selection / Hover halo
            if (isSelected || isHovered) {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.r + 6, 0, Math.PI * 2);
                ctx.fillStyle = accentSoft;
                ctx.fill();
            }

            // Main node circle
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
            ctx.fillStyle = node.data.type === 'paper' ? paperColor : noteColor;
            ctx.fill();

            // Subtle ring distinction on papers
            if (node.data.type === 'paper') {
                ctx.beginPath();
                ctx.arc(node.x, node.y, Math.max(2.5, node.r * 0.36), 0, Math.PI * 2);
                ctx.fillStyle = bgColor;
                ctx.fill();
            }

            // Label
            const maxLen = isSelected || isHovered || sim.camera.k > 1.25 ? 64 : 32;
            const rawTitle = node.data.title;
            const label = rawTitle.length > maxLen ? rawTitle.slice(0, maxLen - 1) + '…' : rawTitle;
            const labelY = node.y + node.r + 6;

            ctx.lineWidth = 3 / sim.camera.k;
            ctx.strokeStyle = bgColor;
            ctx.strokeText(label, node.x, labelY);
            ctx.fillStyle = headingColor;
            ctx.fillText(label, node.x, labelY);

            ctx.restore();
        }

        ctx.restore();
    }

    function tickSimulation() {
        sim.rafId = null;
        if (sim.alpha > 0.004 || sim.dragNode) {
            stepPhysics();
            if (!sim.dragNode) sim.alpha *= 0.96;
            drawGraph();
            sim.rafId = requestAnimationFrame(tickSimulation);
        } else {
            sim.alpha = 0;
            drawGraph();
        }
    }

    function resizeCanvas() {
        const rect = canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        sim.width = Math.max(300, rect.width);
        sim.height = Math.max(300, rect.height);
        canvas.width = Math.round(sim.width * dpr);
        canvas.height = Math.round(sim.height * dpr);
        drawGraph();
    }

    // --- Pointer Interactions on Graph ---
    function screenToWorld(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        return {
            x: (sx - sim.width / 2 - sim.camera.x) / sim.camera.k,
            y: (sy - sim.height / 2 - sim.camera.y) / sim.camera.k
        };
    }

    function findNodeAt(wx, wy) {
        for (let i = sim.nodes.length - 1; i >= 0; i--) {
            const n = sim.nodes[i];
            const hitR = n.r + 5 / sim.camera.k;
            const dx = wx - n.x;
            const dy = wy - n.y;
            if (dx * dx + dy * dy <= hitR * hitR) return n;
        }
        return null;
    }

    canvas.addEventListener('pointerdown', (e) => {
        const world = screenToWorld(e.clientX, e.clientY);
        const hit = findNodeAt(world.x, world.y);
        sim.pointerStart = { x: e.clientX, y: e.clientY };
        sim.movedDuringDown = false;
        canvas.setPointerCapture(e.pointerId);

        if (hit) {
            sim.dragNode = hit;
            wakeSimulation(0.35);
        } else {
            sim.isPanning = true;
            sim.cameraStart = { x: sim.camera.x, y: sim.camera.y };
        }
    });

    canvas.addEventListener('pointermove', (e) => {
        const dxScreen = e.clientX - sim.pointerStart.x;
        const dyScreen = e.clientY - sim.pointerStart.y;
        if (Math.hypot(dxScreen, dyScreen) > 4) sim.movedDuringDown = true;

        const world = screenToWorld(e.clientX, e.clientY);

        if (sim.dragNode) {
            sim.dragNode.x = world.x;
            sim.dragNode.y = world.y;
            wakeSimulation(0.25);
            return;
        }

        if (sim.isPanning) {
            sim.camera.x = sim.cameraStart.x + dxScreen;
            sim.camera.y = sim.cameraStart.y + dyScreen;
            drawGraph();
            return;
        }

        const hit = findNodeAt(world.x, world.y);
        const nextHover = hit ? hit.id : null;
        if (nextHover !== state.hoveredId) {
            state.hoveredId = nextHover;
            canvas.style.cursor = nextHover ? 'pointer' : 'grab';
            drawGraph();
        }
    });

    canvas.addEventListener('pointerup', (e) => {
        canvas.releasePointerCapture(e.pointerId);
        const wasDraggingNode = sim.dragNode;
        sim.dragNode = null;
        sim.isPanning = false;

        if (!sim.movedDuringDown) {
            if (wasDraggingNode) {
                selectNode(wasDraggingNode.id);
            } else {
                selectNode(null);
            }
        }
    });

    canvas.addEventListener('pointercancel', () => {
        sim.dragNode = null;
        sim.isPanning = false;
    });

    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left - sim.width / 2;
        const my = e.clientY - rect.top - sim.height / 2;

        const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextK = Math.min(3.5, Math.max(0.35, sim.camera.k * zoomFactor));
        const ratio = nextK / sim.camera.k;

        sim.camera.x = mx - (mx - sim.camera.x) * ratio;
        sim.camera.y = my - (my - sim.camera.y) * ratio;
        sim.camera.k = nextK;
        drawGraph();
    }, { passive: false });

    document.getElementById('kms-zoom-in').addEventListener('click', () => {
        sim.camera.k = Math.min(3.5, sim.camera.k * 1.2);
        drawGraph();
    });

    document.getElementById('kms-zoom-out').addEventListener('click', () => {
        sim.camera.k = Math.max(0.35, sim.camera.k / 1.2);
        drawGraph();
    });

    document.getElementById('kms-zoom-fit').addEventListener('click', () => {
        sim.camera = { x: 0, y: 0, k: 1 };
        wakeSimulation(0.3);
    });

    // --- Reader Panel ---
    function selectNode(nodeId, centerCamera = false) {
        state.selectedId = nodeId;
        if (!nodeId) {
            syncWorkspaceColumns();
            resizeCanvas();
            return;
        }

        const node = state.data.nodes.find((n) => n.id === nodeId);
        if (!node) {
            state.selectedId = null;
            syncWorkspaceColumns();
            return;
        }

        readerBadgeEl.innerHTML = `<i class="kms-dot ${node.type}"></i> ${node.type === 'paper' ? 'Paper' : 'Note'}${node.collection ? ` · ${escapeHtml(node.collection)}` : ''}`;
        readerTitleEl.textContent = node.title;

        const metaParts = [];
        if (node.type === 'paper') {
            if (node.authors) metaParts.push(node.authors);
            if (node.year) metaParts.push(node.year);
            if (node.venue) metaParts.push(node.venue);
        } else if (node.updatedAt) {
            metaParts.push(`Updated ${node.updatedAt}`);
        }
        readerMetaEl.textContent = metaParts.join(' · ');
        readerMetaEl.hidden = metaParts.length === 0;

        readerTagsEl.innerHTML = (node.tags || [])
            .map((t) => `<span class="kms-tag">#${escapeHtml(t)}</span>`)
            .join('');
        readerTagsEl.hidden = !node.tags || node.tags.length === 0;

        // Paper links (uploaded PDF or external URL)
        const actionLinks = [];
        if (node.pdfPath) {
            const pending = state.pendingUploads.get(node.pdfPath);
            const href = pending ? pending.blobUrl : node.pdfPath;
            actionLinks.push(`<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">Open PDF ↗</a>`);
        }
        if (node.url) {
            actionLinks.push(`<a href="${escapeHtml(node.url)}" target="_blank" rel="noopener noreferrer">External Source ↗</a>`);
        }
        readerLinksEl.innerHTML = actionLinks.join('');
        readerLinksEl.hidden = actionLinks.length === 0;

        readerContentEl.innerHTML = renderMarkdown(node.content || '');

        // Connected backlinks & outgoing links
        const allEdges = computeAllEdges(state.data.nodes, state.data.links);
        const connectedIds = new Set();
        allEdges.forEach((e) => {
            if (e.source === node.id) connectedIds.add(e.target);
            if (e.target === node.id) connectedIds.add(e.source);
        });

        const connectedNodes = Array.from(connectedIds)
            .map((id) => state.data.nodes.find((n) => n.id === id))
            .filter(Boolean);

        if (connectedNodes.length > 0) {
            readerBacklinksWrap.hidden = false;
            readerBacklinksList.innerHTML = connectedNodes.map((cn) => `
                <button type="button" class="kms-backlink-btn" data-jump-id="${escapeHtml(cn.id)}">
                    <i class="kms-dot ${cn.type}"></i>
                    <span>${escapeHtml(cn.title)}</span>
                </button>
            `).join('');
        } else {
            readerBacklinksWrap.hidden = true;
        }

        syncWorkspaceColumns();
        resizeCanvas();

        if (centerCamera) {
            const simNode = sim.nodes.find((sn) => sn.id === nodeId);
            if (simNode) {
                sim.camera.x = -simNode.x * sim.camera.k;
                sim.camera.y = -simNode.y * sim.camera.k;
                drawGraph();
            }
        }
    }

    document.getElementById('kms-reader-close').addEventListener('click', () => selectNode(null));

    readerContentEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.kms-wikilink');
        if (!btn) return;
        const targetTitle = btn.dataset.wikilink.toLowerCase();
        const target = state.data.nodes.find((n) => n.title.toLowerCase() === targetTitle);
        if (target) selectNode(target.id, true);
    });

    readerBacklinksList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-jump-id]');
        if (btn) selectNode(btn.dataset.jumpId, true);
    });

    // --- Owner Editor Logic ---
    function switchEditorTab(tabName, keepEditing = false) {
        state.activeTab = tabName;
        editorPanelEl.querySelectorAll('.kms-tab').forEach((btn) => {
            const active = btn.dataset.tab === tabName;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', String(active));
        });

        if (tabName === 'organize') {
            itemForm.hidden = true;
            organizeView.hidden = false;
            renderOrganizeTree();
            return;
        }

        itemForm.hidden = false;
        organizeView.hidden = true;

        if (!keepEditing) {
            resetEditorForm(tabName);
        } else {
            itemTypeInput.value = tabName;
            paperFieldsEl.hidden = tabName !== 'paper';
            saveBtn.textContent = state.editingId
                ? `Update ${tabName === 'paper' ? 'Paper' : 'Note'}`
                : `Save ${tabName === 'paper' ? 'Paper' : 'Note'}`;
        }
    }

    function resetEditorForm(type = state.activeTab === 'paper' ? 'paper' : 'note') {
        state.editingId = null;
        itemIdInput.value = '';
        itemTypeInput.value = type;
        titleInput.value = '';
        authorsInput.value = '';
        yearInput.value = '';
        venueInput.value = '';
        pdfFileInput.value = '';
        currentFormPdfPath = '';
        pdfCurrentEl.textContent = '';
        urlInput.value = '';
        collectionInput.value = '';
        tagsInput.value = '';
        contentInput.value = '';
        paperFieldsEl.hidden = type !== 'paper';
        saveBtn.textContent = `Save ${type === 'paper' ? 'Paper' : 'Note'}`;
        refreshEditorHelpers(null);
    }

    function loadNodeIntoEditor(nodeId) {
        const node = state.data.nodes.find((n) => n.id === nodeId);
        if (!node) return;

        state.editingId = node.id;
        switchEditorTab(node.type, true);

        itemIdInput.value = node.id;
        titleInput.value = node.title || '';
        authorsInput.value = node.authors || '';
        yearInput.value = node.year || '';
        venueInput.value = node.venue || '';
        pdfFileInput.value = '';
        currentFormPdfPath = node.pdfPath || '';
        pdfCurrentEl.innerHTML = currentFormPdfPath
            ? `Attached: <code>${escapeHtml(currentFormPdfPath)}</code> <button type="button" id="kms-clear-pdf-btn" class="kms-btn-ghost" style="border:none;cursor:pointer;text-decoration:underline;font-size:0.78rem;">Remove</button>`
            : '';
        urlInput.value = node.url || '';
        collectionInput.value = node.collection || '';
        tagsInput.value = (node.tags || []).join(', ');
        contentInput.value = node.content || '';

        refreshEditorHelpers(node.id);
    }

    pdfCurrentEl.addEventListener('click', (e) => {
        if (e.target.id === 'kms-clear-pdf-btn') {
            currentFormPdfPath = '';
            pdfFileInput.value = '';
            pdfCurrentEl.textContent = '';
        }
    });

    editorPanelEl.querySelectorAll('.kms-tab').forEach((btn) => {
        btn.addEventListener('click', () => switchEditorTab(btn.dataset.tab, false));
    });

    resetFormBtn.addEventListener('click', () => {
        resetEditorForm(state.activeTab === 'paper' ? 'paper' : 'note');
    });

    wikilinkSelect.addEventListener('change', () => {
        const val = wikilinkSelect.value;
        if (!val) return;
        const token = `[[${val}]]`;
        const start = contentInput.selectionStart ?? contentInput.value.length;
        const end = contentInput.selectionEnd ?? contentInput.value.length;
        contentInput.value = contentInput.value.slice(0, start) + token + contentInput.value.slice(end);
        contentInput.focus();
        wikilinkSelect.value = '';
    });

    pdfFileInput.addEventListener('change', () => {
        const file = pdfFileInput.files[0];
        if (!file) return;
        if (file.size > 35 * 1024 * 1024) {
            pdfCurrentEl.textContent = 'PDF exceeds 35 MB GitHub browser API limit — prefer linking arXiv/DOI.';
            pdfFileInput.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const base64 = result.includes(',') ? result.split(',')[1] : result;
            const safeName = `${slugify(file.name.replace(/\.pdf$/i, ''))}.pdf`;
            const targetPath = `papers/${safeName}`;
            const blobUrl = URL.createObjectURL(file);

            state.pendingUploads.set(targetPath, { base64, blobUrl, fileName: file.name });
            currentFormPdfPath = targetPath;
            pdfCurrentEl.innerHTML = `Queued: <code>${escapeHtml(targetPath)}</code>`;
            if (!titleInput.value.trim()) {
                titleInput.value = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
            }
        };
        reader.readAsDataURL(file);
    });

    itemForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!state.isOwner) return;

        const type = itemTypeInput.value === 'paper' ? 'paper' : 'note';
        const title = titleInput.value.trim();
        if (!title) return;

        const today = new Date().toISOString().slice(0, 10);
        const existingId = itemIdInput.value;
        let id = existingId;
        if (!id) {
            const base = `${type}-${slugify(title)}`;
            id = state.data.nodes.some((n) => n.id === base) ? `${base}-${Date.now().toString(36).slice(-4)}` : base;
        }

        const collection = collectionInput.value.trim();
        if (collection && !state.data.collections.includes(collection)) {
            state.data.collections.push(collection);
        }

        const tags = tagsInput.value
            .split(',')
            .map((t) => t.trim().replace(/^#/, ''))
            .filter(Boolean);

        const prevNode = state.data.nodes.find((n) => n.id === id);
        const updatedNode = {
            id,
            type,
            title,
            collection,
            tags,
            content: contentInput.value.trim(),
            createdAt: prevNode?.createdAt || today,
            updatedAt: today
        };

        if (type === 'paper') {
            updatedNode.authors = authorsInput.value.trim();
            updatedNode.year = yearInput.value.trim();
            updatedNode.venue = venueInput.value.trim();
            updatedNode.url = urlInput.value.trim();
            updatedNode.pdfPath = currentFormPdfPath;
        }

        if (prevNode) {
            const idx = state.data.nodes.findIndex((n) => n.id === id);
            state.data.nodes[idx] = updatedNode;
        } else {
            state.data.nodes.push(updatedNode);
        }

        // Update explicit links for this node
        const checkedTargets = Array.from(connectionsListEl.querySelectorAll('input[type="checkbox"]:checked'))
            .map((cb) => cb.value);

        state.data.links = (state.data.links || []).filter((l) => l.source !== id && l.target !== id);
        checkedTargets.forEach((targetId) => {
            state.data.links.push({ source: id, target: targetId });
        });

        state.data.updatedAt = new Date().toISOString();

        saveDraftToStorage();
        refreshCollectionSelectors();
        rebuildSimulation(false);
        selectNode(id, false);
        resetEditorForm(type);
    });

    document.getElementById('kms-edit-selected-btn').addEventListener('click', () => {
        if (state.isOwner && state.selectedId) {
            loadNodeIntoEditor(state.selectedId);
        }
    });

    document.getElementById('kms-delete-selected-btn').addEventListener('click', () => {
        if (!state.isOwner || !state.selectedId) return;
        const node = state.data.nodes.find((n) => n.id === state.selectedId);
        if (!node || !confirm(`Delete "${node.title}"?`)) return;

        state.data.nodes = state.data.nodes.filter((n) => n.id !== node.id);
        state.data.links = (state.data.links || []).filter((l) => l.source !== node.id && l.target !== node.id);
        if (state.editingId === node.id) resetEditorForm();

        saveDraftToStorage();
        refreshCollectionSelectors();
        selectNode(null);
        rebuildSimulation(false);
        refreshEditorHelpers(null);
    });

    document.getElementById('kms-add-collection-btn').addEventListener('click', () => {
        const input = document.getElementById('kms-new-collection');
        const name = input.value.trim();
        if (!name) return;
        if (!state.data.collections.includes(name)) {
            state.data.collections.push(name);
            saveDraftToStorage();
            refreshCollectionSelectors();
            renderOrganizeTree();
        }
        input.value = '';
    });

    treeContainerEl.addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-edit-id]');
        if (editBtn) {
            e.stopPropagation();
            loadNodeIntoEditor(editBtn.dataset.editId);
            return;
        }
        const row = e.target.closest('[data-node-id]');
        if (row) {
            selectNode(row.dataset.nodeId, true);
        }
    });

    document.getElementById('kms-export-btn').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'notes.json';
        a.click();
    });

    // --- Toolbar Filters ---
    searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value;
        rebuildSimulation(false);
    });

    document.querySelectorAll('.kms-filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.kms-filter-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            state.filterType = btn.dataset.type;
            rebuildSimulation(false);
        });
    });

    collectionFilterEl.addEventListener('change', () => {
        state.filterCollection = collectionFilterEl.value;
        rebuildSimulation(false);
    });

    // --- Owner Authentication & Atomic GitHub Publish ---
    const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

    async function verifyGitHubToken(token) {
        const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`, {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json'
            }
        });
        if (!res.ok) throw new Error('Invalid token or repository unreachable.');
        const repo = await res.json();
        if (!repo.permissions || !repo.permissions.push) {
            throw new Error(`Token does not have write permission on ${REPO_OWNER}/${REPO_NAME}.`);
        }
        return repo.default_branch || 'main';
    }

    function unlockOwnerMode(mode, token = '', branch = 'main') {
        state.isOwner = true;
        state.authMode = mode;
        state.ghToken = token;
        state.defaultBranch = branch;
        refreshEditorHelpers(state.editingId);
        syncWorkspaceColumns();
        resizeCanvas();
    }

    function lockOwnerMode() {
        state.isOwner = false;
        state.authMode = null;
        state.ghToken = '';
        localStorage.removeItem(STORAGE_TOKEN_KEY);
        syncWorkspaceColumns();
        resizeCanvas();
    }

    authBtn.addEventListener('click', () => {
        if (state.isOwner) {
            lockOwnerMode();
            return;
        }
        authMsg.textContent = '';
        authMsg.classList.remove('error');
        tokenInput.value = '';
        localDraftBtn.hidden = !isLocalhost;
        authModal.hidden = false;
        tokenInput.focus();
    });

    document.getElementById('kms-auth-cancel').addEventListener('click', () => {
        authModal.hidden = true;
    });

    authModal.addEventListener('click', (e) => {
        if (e.target === authModal) authModal.hidden = true;
    });

    localDraftBtn.addEventListener('click', () => {
        if (!isLocalhost) return;
        authModal.hidden = true;
        unlockOwnerMode('local');
    });

    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = tokenInput.value.trim();
        if (!token) return;

        const submitBtn = document.getElementById('kms-auth-submit');
        submitBtn.disabled = true;
        authMsg.classList.remove('error');
        authMsg.textContent = 'Verifying repository write access...';

        try {
            const branch = await verifyGitHubToken(token);
            localStorage.setItem(STORAGE_TOKEN_KEY, token);
            authModal.hidden = true;
            unlockOwnerMode('github', token, branch);
        } catch (err) {
            authMsg.classList.add('error');
            authMsg.textContent = err.message || 'Verification failed.';
        } finally {
            submitBtn.disabled = false;
        }
    });

    async function ghApi(path, method = 'GET', body = null) {
        const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${state.ghToken}`,
                Accept: 'application/vnd.github+json',
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body: body ? JSON.stringify(body) : null
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || `GitHub API error (${res.status})`);
        }
        return res.json();
    }

    publishBtn.addEventListener('click', async () => {
        if (!state.isOwner || state.authMode !== 'github' || !state.ghToken) return;

        publishBtn.disabled = true;
        syncBadgeEl.textContent = 'Publishing to GitHub...';

        try {
            const ref = await ghApi(`/git/ref/heads/${state.defaultBranch}`);
            const latestCommitSha = ref.object.sha;
            const latestCommit = await ghApi(`/git/commits/${latestCommitSha}`);
            const baseTreeSha = latestCommit.tree.sha;

            const treeEntries = [];

            // Upload any queued PDFs as base64 Git blobs
            for (const [pdfPath, info] of state.pendingUploads.entries()) {
                const stillReferenced = state.data.nodes.some((n) => n.pdfPath === pdfPath);
                if (!stillReferenced) continue;
                const blob = await ghApi('/git/blobs', 'POST', {
                    content: info.base64,
                    encoding: 'base64'
                });
                treeEntries.push({
                    path: pdfPath,
                    mode: '100644',
                    type: 'blob',
                    sha: blob.sha
                });
            }

            // Prepare clean notes.json blob
            const cleanPayload = {
                updatedAt: new Date().toISOString(),
                collections: getAllCollections(),
                nodes: state.data.nodes,
                links: state.data.links
            };

            const jsonBlob = await ghApi('/git/blobs', 'POST', {
                content: JSON.stringify(cleanPayload, null, 2) + '\n',
                encoding: 'utf-8'
            });

            treeEntries.push({
                path: DATA_PATH,
                mode: '100644',
                type: 'blob',
                sha: jsonBlob.sha
            });

            const newTree = await ghApi('/git/trees', 'POST', {
                base_tree: baseTreeSha,
                tree: treeEntries
            });

            const newCommit = await ghApi('/git/commits', 'POST', {
                message: 'Update notes graph',
                tree: newTree.sha,
                parents: [latestCommitSha]
            });

            await ghApi(`/git/refs/heads/${state.defaultBranch}`, 'PATCH', {
                sha: newCommit.sha
            });

            state.data = cleanPayload;
            state.liveSnapshot = JSON.parse(JSON.stringify(cleanPayload));
            clearDraftStorage();
            syncBadgeEl.textContent = 'Published ✓';
        } catch (err) {
            syncBadgeEl.textContent = 'Publish failed';
            alert(`Could not publish to GitHub: ${err.message}`);
        } finally {
            publishBtn.disabled = false;
        }
    });

    discardBtn.addEventListener('click', () => {
        if (!state.liveSnapshot || !confirm('Discard unpublished local changes and revert to live data?')) return;
        state.data = JSON.parse(JSON.stringify(state.liveSnapshot));
        clearDraftStorage();
        refreshCollectionSelectors();
        selectNode(null);
        resetEditorForm();
        rebuildSimulation(true);
    });

    // --- Initialization ---
    async function init() {
        try {
            const res = await fetch(`${DATA_PATH}?t=${Date.now()}`);
            if (res.ok) {
                const json = await res.json();
                state.data = json;
                state.liveSnapshot = JSON.parse(JSON.stringify(json));
            }
        } catch (_) {}

        const savedDraft = localStorage.getItem(STORAGE_DRAFT_KEY);
        if (savedDraft) {
            try {
                state.data = JSON.parse(savedDraft);
                state.isDirty = true;
            } catch (_) {}
        }

        refreshCollectionSelectors();
        resizeCanvas();
        rebuildSimulation(true);

        const ro = new ResizeObserver(() => resizeCanvas());
        ro.observe(canvas.parentElement);

        window.addEventListener('themechange', () => drawGraph());

        // Restore saved owner session if valid
        const savedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
        if (savedToken) {
            verifyGitHubToken(savedToken)
                .then((branch) => unlockOwnerMode('github', savedToken, branch))
                .catch(() => localStorage.removeItem(STORAGE_TOKEN_KEY));
        }
    }

    init();
})();
