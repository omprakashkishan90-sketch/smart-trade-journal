import { db } from './firebase-config.js';
import { collection, addDoc, deleteDoc, doc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

function getMistakesKey() {
    const user = typeof window.getCurrentUser === 'function'
        ? window.getCurrentUser()
        : (localStorage.getItem('tradeVaultUser') || 'guest');
    return `tv_mistakes_${user}`;
}

function readLocalMistakes() {
    try {
        const raw = localStorage.getItem(getMistakesKey());
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeLocalMistakes(items) {
    try {
        localStorage.setItem(getMistakesKey(), JSON.stringify(items));
    } catch {
        // Ignore storage errors
    }
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

window.renderMistakesCounter = async function() {
    const container = document.getElementById('mistakes-list-container');
    const countEl = document.getElementById('mistakes-total-count');
    const dateInput = document.getElementById('mistake-date-input');
    if (!container || !countEl) return;

    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().slice(0, 10);
    }

    const user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : '';
    let items = readLocalMistakes();

    if (user) {
        try {
            const q = query(collection(db, "mistakes"), where("userEmail", "==", user));
            const snap = await getDocs(q);
            const cloudItems = [];
            snap.forEach((d) => cloudItems.push({ id: d.id, ...d.data() }));
            if (cloudItems.length > 0 || items.length === 0) {
                items = cloudItems;
                writeLocalMistakes(items);
            }
        } catch {
            // Keep local cache if Firestore rules block reads
        }
    }

    items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    countEl.innerText = String(items.length);

    if (items.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 italic text-center py-6">No mistakes logged yet.</p>`;
        return;
    }

    container.innerHTML = items.map((m) => `
        <div class="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
            <div>
                <div class="flex items-center gap-2 mb-1">
                    <span class="text-[10px] font-black uppercase bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 rounded-full">${escapeHtml(m.type || 'Mistake')}</span>
                    <span class="text-[11px] font-bold text-slate-400">${escapeHtml(m.date || '-')}</span>
                </div>
                <p class="text-xs font-semibold text-slate-700 dark:text-slate-200">${escapeHtml(m.note || 'No details provided.')}</p>
            </div>
            <button onclick="window.removeMistakeLog('${escapeHtml(m.id)}')" class="text-rose-500 hover:text-rose-700 text-xs font-black px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-900/20">✕</button>
        </div>
    `).join('');
};

window.addMistakeLog = async function() {
    const user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : '';
    const date = document.getElementById('mistake-date-input')?.value || new Date().toISOString().slice(0, 10);
    const type = document.getElementById('mistake-type-input')?.value || 'Rule Broken';
    const noteEl = document.getElementById('mistake-note-input');
    const note = (noteEl?.value || '').trim();

    if (!note) {
        window.showToast?.("Write a short mistake note first!", "error");
        return;
    }

    const payload = { userEmail: user, date, type, note, createdAt: Date.now() };
    let localId = `local_${Date.now()}`;

    if (user) {
        try {
            const ref = await addDoc(collection(db, "mistakes"), payload);
            localId = ref.id;
        } catch {
            // Keep local copy if Firestore write fails
        }
    }

    const current = readLocalMistakes();
    current.unshift({ id: localId, ...payload });
    writeLocalMistakes(current);

    if (noteEl) noteEl.value = '';
    window.showToast?.("Mistake logged!");
    await window.renderMistakesCounter();
};

window.removeMistakeLog = async function(id) {
    if (!id) return;
    if (!String(id).startsWith('local_')) {
        try {
            await deleteDoc(doc(db, "mistakes", id));
        } catch {
            // Ignore cloud error if local-only
        }
    }
    const next = readLocalMistakes().filter((item) => item.id !== id);
    writeLocalMistakes(next);
    window.showToast?.("Mistake removed.");
    await window.renderMistakesCounter();
};

const prevSwitchTab = window.switchTab;
window.switchTab = function(tabName) {
    if (typeof prevSwitchTab === 'function') {
        prevSwitchTab(tabName);
    }
    const mistakesTab = document.getElementById('tab-mistakes');
    if (tabName === 'mistakes') {
        document.querySelectorAll('.tab-content').forEach((el) => {
            el.classList.add('hidden');
            el.classList.remove('active');
        });
        if (mistakesTab) {
            mistakesTab.classList.remove('hidden');
            mistakesTab.classList.add('active');
        }
        window.renderMistakesCounter();
    } else if (mistakesTab) {
        mistakesTab.classList.add('hidden');
        mistakesTab.classList.remove('active');
    }
};
