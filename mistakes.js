import { db } from './firebase-config.js';
import { collection, addDoc, deleteDoc, doc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const WEB3FORMS_KEY = "8e21fed3-cf5f-4858-a3ef-cdcf9fe34c96";
const OTP_MAX_REMOVES = 10;

let deleteSession = {
    unlocked: false,
    remaining: 0,
    pendingOtp: null,
    expiresAt: 0,
    pendingDeleteId: null
};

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

function updateOtpBadge() {
    const badge = document.getElementById('mistake-otp-status');
    if (!badge) return;
    if (deleteSession.unlocked && deleteSession.remaining > 0) {
        badge.innerText = `OTP Active: ${deleteSession.remaining}/${OTP_MAX_REMOVES} removes left`;
        badge.className = "text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-1 rounded-full";
    } else {
        badge.innerText = "Delete Locked (OTP required)";
        badge.className = "text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 px-3 py-1 rounded-full";
    }
}

function ensureOtpModal() {
    if (document.getElementById('mistakeOtpModal')) return;
    const modal = document.createElement('div');
    modal.id = 'mistakeOtpModal';
    modal.className = "fixed inset-0 bg-slate-900 bg-opacity-60 hidden items-center justify-center z-[180] p-4 backdrop-blur-xs";
    modal.innerHTML = `
        <div class="bg-white dark:bg-[#1f2937] rounded-[28px] shadow-2xl w-full max-w-sm p-6 border border-slate-200 dark:border-slate-700 relative">
            <button onclick="window.closeMistakeOtpModal()" class="absolute top-4 right-4 text-slate-400 hover:text-rose-500 text-xl font-black">&times;</button>
            <h3 class="text-lg font-black text-slate-900 dark:text-white mb-1">🔐 OTP Required</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 font-medium mb-4">1 OTP unlocks up to <strong>10 removes</strong>. After 10, a new OTP is required.</p>
            <div class="space-y-3">
                <button onclick="window.sendMistakeDeleteOtp()" class="w-full bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white font-black py-3 rounded-xl text-xs transition">Send 6-Digit OTP 📧</button>
                <input id="mistake-otp-input" type="text" maxlength="6" placeholder="Enter 6-digit OTP" class="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-black text-center tracking-widest text-sm text-slate-900 dark:text-white">
                <button onclick="window.verifyMistakeDeleteOtp()" class="w-full bg-rose-600 hover:bg-rose-500 text-white font-black py-3 rounded-xl text-xs transition">Verify & Remove</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

window.closeMistakeOtpModal = function() {
    const modal = document.getElementById('mistakeOtpModal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
    deleteSession.pendingDeleteId = null;
};

window.sendMistakeDeleteOtp = async function() {
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    deleteSession.pendingOtp = otp;
    deleteSession.expiresAt = Date.now() + 2 * 60 * 1000; // 2 min validity

    const formData = new FormData();
    formData.append("access_key", WEB3FORMS_KEY);
    formData.append("subject", "Trade Vault - Mistake/Rule Delete OTP");
    formData.append("email", "fxarjun812@gmail.com");
    formData.append("message", `Your OTP to unlock deleting up to ${OTP_MAX_REMOVES} items is: ${otp}\nValid for 2 minutes.`);

    try {
        window.showToast?.("Sending OTP... ⏳");
        const res = await fetch("https://api.web3forms.com/submit", { method: "POST", body: formData });
        const data = await res.json();
        if (data.success) {
            window.showToast?.("OTP sent to your email! ✅");
        } else {
            window.showToast?.("OTP send failed: " + (data.message || "Error"), "error");
        }
    } catch {
        window.showToast?.("Network error sending OTP.", "error");
    }
};

window.verifyMistakeDeleteOtp = async function() {
    const entered = (document.getElementById('mistake-otp-input')?.value || '').trim();
    if (!deleteSession.pendingOtp || Date.now() > deleteSession.expiresAt) {
        window.showToast?.("OTP expired. Send a new OTP.", "error");
        return;
    }
    if (entered !== deleteSession.pendingOtp) {
        window.showToast?.("Invalid OTP!", "error");
        return;
    }

    deleteSession.unlocked = true;
    deleteSession.remaining = OTP_MAX_REMOVES;
    deleteSession.pendingOtp = null;
    document.getElementById('mistake-otp-input').value = '';

    const targetId = deleteSession.pendingDeleteId;
    window.closeMistakeOtpModal();
    updateOtpBadge();
    window.showToast?.(`Unlocked! You can remove up to ${OTP_MAX_REMOVES} items.`);

    if (targetId) {
        await performDelete(targetId);
    }
};

async function performDelete(id) {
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

    deleteSession.remaining = Math.max(0, deleteSession.remaining - 1);
    if (deleteSession.remaining === 0) {
        deleteSession.unlocked = false;
        window.showToast?.("10/10 removes used. Locked again—new OTP required next time.");
    } else {
        window.showToast?.(`Removed! (${deleteSession.remaining}/${OTP_MAX_REMOVES} left on this OTP)`);
    }

    updateOtpBadge();
    await window.renderMistakesCounter();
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
    updateOtpBadge();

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
            <button onclick="window.removeMistakeLog('${escapeHtml(m.id)}')" class="text-rose-500 hover:text-rose-700 text-xs font-black px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-900/20" title="OTP Protected Delete">✕</button>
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
    if (deleteSession.unlocked && deleteSession.remaining > 0) {
        await performDelete(id);
        return;
    }

    ensureOtpModal();
    deleteSession.pendingDeleteId = id;
    const modal = document.getElementById('mistakeOtpModal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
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
