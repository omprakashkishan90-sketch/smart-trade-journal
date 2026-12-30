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
        window.showToast("Groq API Key saved securely!");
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

function buildVaultContext(username) {
    const currentEq = document.getElementById("dash-equity")?.innerText || "$0.00";
    const winR = document.getElementById("dash-winrate-text")?.innerText || "0%";
    const totalT = document.getElementById("dash-totaltrades")?.innerText || "0";
    const totalPips = document.getElementById("ai-total-pips")?.innerText || "+0.0";

    const trades = typeof window.getTradesCache === "function" ? window.getTradesCache() : [];
    const strategies = typeof window.getStrategiesCache === "function" ? window.getStrategiesCache() : [];
    const userEmail = typeof window.getCurrentUser === "function" ? window.getCurrentUser() : "guest";

    // Mistakes breakdown
    let mistakes = [];
    try {
        const raw = localStorage.getItem(`tv_mistakes_${userEmail}`);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) mistakes = parsed;
    } catch {
        // Ignore storage parse error
    }

    const mistakeCounts = {};
    mistakes.forEach((m) => {
        const tag = m.type || "Other";
        mistakeCounts[tag] = (mistakeCounts[tag] || 0) + 1;
    });

    // Trade analytics
    let netPl = 0;
    let wins = 0;
    let losses = 0;
    let ctc = 0;
    const emotionStats = {};
    const stratStats = {};
    const assetStats = {};

    trades.forEach((t) => {
        const amt = parseFloat(t.amount || 0);
        netPl += amt;
        if (amt > 1) wins++;
        else if (amt < -1) losses++;
        else ctc++;

        const emo = t.emotion || "Neutral";
        emotionStats[emo] = (emotionStats[emo] || 0) + amt;

        const strat = t.strategy || "Manual";
        stratStats[strat] = (stratStats[strat] || 0) + amt;

        const asset = t.asset || "XAUUSD";
        assetStats[asset] = (assetStats[asset] || 0) + amt;
    });

    const recentTrades = [...trades]
        .slice(-10)
        .reverse()
        .map((t) => `${t.date || "-"} | ${t.asset || "XAUUSD"} | ${String(t.direction || "buy").toUpperCase()} | $${parseFloat(t.amount || 0).toFixed(2)} | ${t.pips ?? "-"}p | ${t.emotion || "Neutral"} | ${t.strategy || "-"}`)
        .join("\n");

    const stratList = strategies.map((s) => s.name).filter(Boolean).join(", ") || "Price Action / 15m zones";
    const recentMistakes = mistakes
        .slice(0, 8)
        .map((m) => `${m.date || "-"} [${m.type || "Mistake"}]: ${m.note || ""}`)
        .join("\n");

    return `
TRADER: ${username}
ACTIVE SNAPSHOT: Equity ${currentEq}, WinRate ${winR}, Executions ${totalT}, TotalPips ${totalPips}, NetPL $${netPl.toFixed(2)}
OUTCOMES: Wins ${wins}, Losses ${losses}, Breakeven/CTC ${ctc}
STRATEGIES: ${stratList}
P/L BY EMOTION: ${JSON.stringify(emotionStats)}
P/L BY STRATEGY: ${JSON.stringify(stratStats)}
P/L BY ASSET: ${JSON.stringify(assetStats)}
LOGGED MISTAKES COUNT (${mistakes.length}): ${JSON.stringify(mistakeCounts)}
RECENT MISTAKES:
${recentMistakes || "None logged."}
RECENT 10 TRADES:
${recentTrades || "No trades yet."}
`.trim();
}

function appendUserBubble(chatBox, text) {
    const wrap = document.createElement("div");
    wrap.className = "bg-blue-600 text-white p-5 rounded-3xl rounded-tr-none self-end max-w-[85%] shadow-md";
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
        ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 p-5 rounded-3xl rounded-tl-none self-start max-w-[85%] shadow-sm"
        : "bg-slate-50 dark:bg-slate-800 p-5 rounded-3xl rounded-tl-none self-start max-w-[85%] border border-slate-100 dark:border-slate-700 shadow-sm";

    const p = document.createElement("p");
    p.className = isError
        ? "text-sm font-bold whitespace-pre-wrap"
        : "text-sm font-semibold text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap";

    if (isError) {
        p.textContent = text;
    } else {
        const parts = String(text || "").split(/(\*\*.*?\*\*)/g);
        parts.forEach((part) => {
            if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
                const strong = document.createElement("strong");
                strong.className = "text-blue-500 dark:text-blue-400";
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
                temperature: 0.4,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userText }
                ]
            })
        });

        const data = await response.json();
        if (response.ok && data?.choices?.[0]?.message?.content) {
            return data.choices[0].message.content.trim();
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
        : { username: "Trader" };

    appendUserBubble(chatBox, userText);
    inputEl.value = "";

    const thinkingId = "thinking-" + Date.now();
    const thinkingWrap = document.createElement("div");
    thinkingWrap.id = thinkingId;
    thinkingWrap.className = "bg-slate-50 dark:bg-slate-800 p-5 rounded-3xl rounded-tl-none self-start max-w-[85%] border border-slate-100 dark:border-slate-700";
    thinkingWrap.innerHTML = `<p class="text-sm font-bold text-slate-400 animate-pulse">Analyzing full vault data...</p>`;
    chatBox.appendChild(thinkingWrap);
    chatBox.scrollTop = chatBox.scrollHeight;

    const vaultContext = buildVaultContext(currentUserProfile.username || "Trader");
    const systemPrompt = `You are an elite, direct Forex & XAUUSD trading coach inside Trade Vault Pro. Analyze the trader's real vault data accurately using the numbers below. Keep answers sharp, practical, and concise with **bold** key takeaways.\n\n${vaultContext}`;

    try {
        const aiText = await callGroqWithFallback(systemPrompt, userText);
        document.getElementById(thinkingId)?.remove();
        appendCoachBubble(chatBox, aiText, false);
    } catch (e) {
        document.getElementById(thinkingId)?.remove();
        appendCoachBubble(chatBox, `Groq API Connection Error: ${e.message}`, true);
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
