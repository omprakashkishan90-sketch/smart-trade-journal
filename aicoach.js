import { db } from './firebase-config.js';
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS = [
    "llama-3.1-8b-instant",
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-20b",
    "gemma2-9b-it"
];

let GROQ_API_KEY = (
    localStorage.getItem("groq_api_key") ||
    localStorage.getItem("geminiApiKey") ||
    ""
).trim();

window.saveApiKey = function() {
    const keyInputEl = document.getElementById("gemini-key-input");
    const keyInput = (keyInputEl?.value || "").trim();
    if (keyInput) {
        localStorage.setItem("groq_api_key", keyInput);
        GROQ_API_KEY = keyInput;
        if (keyInputEl) keyInputEl.value = "";
        document.getElementById("api-setup-box")?.classList.add("hidden");
        window.showToast("Aris 2.1 Groq API Key saved.");
    } else {
        window.showToast("Please enter a valid Groq key", "error");
    }
};

window.addEventListener("DOMContentLoaded", () => {
    if (!GROQ_API_KEY) {
        const apiBox = document.getElementById("api-setup-box");
        if (apiBox) apiBox.classList.remove("hidden");
    }
});

function isCasualGreeting(text) {
    const cleaned = String(text || "").trim().toLowerCase();
    return /^(hi|hello|hey|yo|sup|gm|gn|ping|test|aris|aris 2\.1)[!.?]*$/.test(cleaned);
}

async function fetchReadOnlyDailyNotes(userEmail, activeAccountId) {
    if (!userEmail || userEmail === "guest" || !db) return [];
    const notes = [];
    try {
        const snap = await getDocs(
            query(collection(db, "daily_notes"), where("userEmail", "==", userEmail))
        );
        snap.forEach((d) => {
            const data = d.data() || {};
            if (data.note && (!data.accountId || data.accountId === activeAccountId)) {
                notes.push({
                    date: data.date || "",
                    note: String(data.note).trim()
                });
            }
        });
    } catch {
        // Read-only skip if Firestore rules block reads
    }
    return notes.sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
}

async function buildVaultContext(username) {
    const currentEq = document.getElementById("dash-equity")?.innerText || "$0.00";
    const winR = document.getElementById("dash-winrate-text")?.innerText || "0%";
    const totalT = document.getElementById("dash-totaltrades")?.innerText || "0";
    const totalPips = document.getElementById("ai-total-pips")?.innerText || "+0.0";

    const trades = typeof window.getTradesCache === "function" ? window.getTradesCache() : [];
    const strategies = typeof window.getStrategiesCache === "function" ? window.getStrategiesCache() : [];
    const userEmail = typeof window.getCurrentUser === "function" ? window.getCurrentUser() : "guest";
    const profile = typeof window.getUserProfile === "function" ? window.getUserProfile() : {};
    const activeAccountId = profile?.activeAccountId || "main";

    let mistakes = [];
    try {
        const raw = localStorage.getItem(`tv_mistakes_${userEmail}`);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) mistakes = parsed;
    } catch {
        // Ignore storage parse error
    }

    const dailyNotes = await fetchReadOnlyDailyNotes(userEmail, activeAccountId);

    let netPl = 0;
    const emotionStats = {};
    const stratStats = {};

    trades.forEach((t) => {
        const amt = parseFloat(t.amount || 0);
        netPl += amt;
        const emo = t.emotion || "Neutral";
        emotionStats[emo] = (emotionStats[emo] || 0) + amt;
        const strat = t.strategy || "Manual";
        stratStats[strat] = (stratStats[strat] || 0) + amt;
    });

    const recentTrades = [...trades]
        .slice(-10)
        .reverse()
        .map((t) => `${t.date || "-"} | ${t.asset || "XAUUSD"} | ${String(t.direction || "buy").toUpperCase()} | $${parseFloat(t.amount || 0).toFixed(2)} | ${t.emotion || "Neutral"}`)
        .join("; ");

    const recentMistakes = mistakes
        .slice(0, 6)
        .map((m) => `${m.date || "-"} [${m.type || "Mistake"}]: ${m.note || ""}`)
        .join("; ");

    const recentNotes = dailyNotes
        .map((n) => `${n.date}: ${n.note}`)
        .join(" | ");

    const stratList = strategies
        .map((s) => {
            const ruleCount = Array.isArray(s.rules) ? s.rules.length : 0;
            return `${s.name}(${ruleCount} rules)`;
        })
        .filter(Boolean)
        .join(", ") || "Price Action / 15m zones";

    return `Trader: ${username} | Account: ${activeAccountId} | Equity: ${currentEq} | NetPL: $${netPl.toFixed(2)} | WinRate: ${winR} | Trades: ${totalT} | Pips: ${totalPips} | Strategies: ${stratList} | Emotions: ${JSON.stringify(emotionStats)} | StratPL: ${JSON.stringify(stratStats)} | RecentTrades: ${recentTrades || "none"} | Mistakes(${mistakes.length}): ${recentMistakes || "none"} | DailyNotes(${dailyNotes.length}): ${recentNotes || "none"}`;
}

function cleanReplyText(raw) {
    return String(raw || "")
        .replace(/^#{1,6}\s*/gm, "")
        .replace(/^\|?[-:\s|]+\|?$/gm, "")
        .replace(/^\s*---+\s*$/gm, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function appendUserBubble(chatBox, text) {
    const wrap = document.createElement("div");
    wrap.className = "bg-blue-600 text-white p-4 rounded-3xl rounded-tr-none self-end max-w-[85%] shadow-md";
    const p = document.createElement("p");
    p.className = "text-sm font-semibold whitespace-pre-wrap";
    p.textContent = text;
    wrap.appendChild(p);
    chatBox.appendChild(wrap);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function appendCoachBubble(chatBox, text, isError = false) {
    const wrap = document.createElement("div");
    wrap.className = isError
        ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 p-4 rounded-3xl rounded-tl-none self-start max-w-[85%] shadow-sm"
        : "bg-slate-50 dark:bg-slate-800 p-4 rounded-3xl rounded-tl-none self-start max-w-[85%] border border-slate-100 dark:border-slate-700 shadow-sm";

    const p = document.createElement("p");
    p.className = isError
        ? "text-sm font-bold whitespace-pre-wrap"
        : "text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap";

    if (isError) {
        p.textContent = text;
    } else {
        const parts = String(text || "").split(/(\*\*.*?\*\*)/g);
        parts.forEach((part) => {
            if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
                const strong = document.createElement("strong");
                strong.className = "text-blue-600 dark:text-blue-400";
                strong.textContent = part.slice(2, -2);
                p.appendChild(strong);
            } else {
                p.appendChild(document.createTextNode(part));
            }
        });
    }

    wrap.appendChild(p);
    chatBox.appendChild(wrap);
    chatBox.scrollTop = chatBox.scrollHeight;
}

async function callGroqWithFallback(systemPrompt, userText) {
    let lastError = "Unknown error";

    for (const model of GROQ_MODELS) {
        const response = await fetch(GROQ_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model,
                temperature: 0.45,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userText }
                ]
            })
        });

        const data = await response.json();
        if (response.ok && data?.choices?.[0]?.message?.content) {
            return cleanReplyText(data.choices[0].message.content);
        }

        lastError = data?.error?.message || `HTTP ${response.status}`;
        const modelIssue = /model.*(not exist|access|decommissioned|not found)/i.test(lastError);
        if (!modelIssue) {
            throw new Error(lastError);
        }
    }

    throw new Error(lastError);
}

window.sendAiMessage = async function() {
    const inputEl = document.getElementById("ai-msg-input");
    const userText = (inputEl?.value || "").trim();
    if (!userText) return;

    if (!GROQ_API_KEY) {
        window.showToast("Please enter Groq API Key first in Settings! ⚙️", "error");
        document.getElementById("api-setup-box")?.classList.remove("hidden");
        return;
    }

    const chatBox = document.getElementById("ai-chat-box");
    if (!chatBox) return;

    const currentUserProfile = typeof window.getUserProfile === "function"
        ? window.getUserProfile()
        : { username: "Arjun" };

    appendUserBubble(chatBox, userText);
    inputEl.value = "";

    const thinkingId = "thinking-" + Date.now();
    const thinkingWrap = document.createElement("div");
    thinkingWrap.id = thinkingId;
    thinkingWrap.className = "bg-slate-50 dark:bg-slate-800 p-4 rounded-3xl rounded-tl-none self-start max-w-[85%] border border-slate-100 dark:border-slate-700";
    thinkingWrap.innerHTML = `<p class="text-xs font-bold text-slate-400 animate-pulse">Aris 2.1...</p>`;
    chatBox.appendChild(thinkingWrap);
    chatBox.scrollTop = chatBox.scrollHeight;

    const vaultContext = await buildVaultContext(currentUserProfile.username || "Arjun");
    const casual = isCasualGreeting(userText);

    const systemPrompt = casual
        ? `You are Aris 2.1, a calm, direct work-friend and trading partner (like a grounded Claude colleague—no overly bubbly hype, no emojis spam). Reply in 1 short sentence. Only share vault stats if asked.`
        : `You are Aris 2.1, a sharp, grounded work-friend and trading partner inside Trade Vault Pro (like a direct Claude colleague—not overly chatty or sycophantic). Answer exactly what is asked in 2-5 short lines or tight bullets. Never use markdown tables or # headings. Use vault data only when relevant to the question.\n\nVault context (for reference only): ${vaultContext}`;

    try {
        const aiText = await callGroqWithFallback(systemPrompt, userText);
        document.getElementById(thinkingId)?.remove();
        appendCoachBubble(chatBox, aiText, false);
    } catch (e) {
        document.getElementById(thinkingId)?.remove();
        appendCoachBubble(chatBox, `Aris 2.1 connection error: ${e.message}`, true);
    }
};

const aiInput = document.getElementById("ai-msg-input");
if (aiInput) {
    aiInput.addEventListener("keypress", function(event) {
        if (event.key === "Enter") {
            event.preventDefault();
            window.sendAiMessage();
        }
    });
}
