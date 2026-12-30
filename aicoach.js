const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.3-70b-versatile";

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

    const strategies = typeof window.getStrategiesCache === "function" ? window.getStrategiesCache() : [];
    const stratNames = strategies.map((s) => s.name).filter(Boolean).join(", ") || "Price Action / 15m zones";

    const userEmail = typeof window.getCurrentUser === "function" ? window.getCurrentUser() : "guest";
    let mistakesCount = 0;
    try {
        const raw = localStorage.getItem(`tv_mistakes_${userEmail}`);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) mistakesCount = parsed.length;
    } catch {
        // Ignore storage parse error
    }

    return `Trader: ${username}, Equity: ${currentEq}, WinRate: ${winR}, Executions: ${totalT}, TotalPips: ${totalPips}, LoggedMistakes: ${mistakesCount}, Strategies: ${stratNames}`;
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
    thinkingWrap.innerHTML = `<p class="text-sm font-bold text-slate-400 animate-pulse">Analyzing vault with Groq...</p>`;
    chatBox.appendChild(thinkingWrap);
    chatBox.scrollTop = chatBox.scrollHeight;

    const vaultContext = buildVaultContext(currentUserProfile.username || "Trader");
    const systemPrompt = `You are a strict, elite trading psychology coach inside Trade Vault Pro powered by Groq. Context: ${vaultContext}. Keep your response concise, actionable, use **bold** only where helpful, and strictly avoid long essays.`;

    try {
        const response = await fetch(GROQ_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: GROQ_MODEL,
                temperature: 0.5,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userText }
                ]
            })
        });

        const data = await response.json();
        if (!response.ok || data.error) {
            throw new Error(data?.error?.message || `Groq HTTP ${response.status}`);
        }

        const aiText = data?.choices?.[0]?.message?.content?.trim() || "No response received.";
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
