import { db } from './firebase-config.js';
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const WEB3FORMS_KEY = "8e21fed3-cf5f-4858-a3ef-cdcf9fe34c96";

window.openLightbox = function(imageSrc) {
    if (!imageSrc || imageSrc.includes('undefined') || imageSrc === window.location.href) return;
    const lightbox = document.getElementById('imageLightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    if (lightbox && lightboxImg) {
        lightboxImg.src = imageSrc;
        lightbox.classList.remove('hidden');
        lightbox.classList.add('flex');
    }
};

window.closeLightbox = function() {
    const lightbox = document.getElementById('imageLightbox');
    if (lightbox) {
        lightbox.classList.add('hidden');
        lightbox.classList.remove('flex');
    }
};

window.openTradeReport = function(trade) {
    if (!trade) return;
    document.getElementById('rep-title').innerText = "Trade Report: " + (trade.strategy || "Manual Execution");
    document.getElementById('rep-date').innerText = "Execution Date: " + (trade.date || "N/A");

    document.getElementById('rep-asset').innerText = trade.asset && trade.asset !== 'undefined' ? trade.asset : 'XAUUSD';
    document.getElementById('rep-strat').innerText = trade.strategy || '-';

    const isBuy = trade.direction === 'buy';
    document.getElementById('rep-direction').innerText = isBuy ? 'BUY' : 'SELL';
    document.getElementById('rep-dir-dot').className = isBuy ? 'w-2 h-2 rounded-full bg-emerald-500' : 'w-2 h-2 rounded-full bg-rose-500';

    document.getElementById('rep-emotion').innerText = trade.emotion || 'Neutral';
    document.getElementById('rep-lot').innerText = trade.lotSize || '0.01';
    document.getElementById('rep-entry').innerText = trade.entry || '-';

    const plAmt = parseFloat(trade.amount || 0);
    const plEl = document.getElementById('rep-pl');

    plEl.innerText = (plAmt >= 0 ? '+$' : '-$') + Math.abs(plAmt).toFixed(2);
    plEl.className = "text-xl font-black " + (plAmt >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400");

    const audioContainer = document.getElementById('rep-audio-container');
    const audioPlayer = document.getElementById('rep-audio-player');

    if (trade.voiceNote && trade.voiceNote.length > 50) {
        audioPlayer.src = trade.voiceNote;
        audioContainer.classList.remove('hidden');
    } else {
        audioPlayer.src = "";
        audioContainer.classList.add('hidden');
    }

    document.getElementById('flex-pair').innerText = trade.asset && trade.asset !== 'undefined' ? trade.asset : 'XAUUSD';
    const flexPl = document.getElementById('flex-pl');

    flexPl.innerText = (plAmt >= 0 ? '+$' : '-$') + Math.abs(plAmt).toFixed(2);
    flexPl.className = "text-[140px] leading-none font-black tracking-tighter " + (plAmt >= 0 ? "text-emerald-400 drop-shadow-[0_0_40px_rgba(52,211,153,0.3)]" : "text-rose-400 drop-shadow-[0_0_40px_rgba(251,113,133,0.3)]");

    document.getElementById('flex-direction').innerText = isBuy ? 'BUY' : 'SELL';
    document.getElementById('flex-direction').className = "text-4xl font-black " + (isBuy ? 'text-emerald-400' : 'text-rose-400');
    document.getElementById('flex-strategy').innerText = trade.strategy || 'SMC';
    document.getElementById('flex-date').innerText = trade.date || '-';

    const emBadge = document.getElementById('flex-emotion-badge');
    emBadge.innerText = trade.emotion || 'Neutral';

    const chartImg = document.getElementById('rep-chart-img');
    const chartNoImg = document.getElementById('rep-chart-noimg');

    if (trade.chartImg && trade.chartImg.length > 50) {
        chartImg.src = trade.chartImg;
        chartImg.classList.remove('hidden');
        chartNoImg.classList.add('hidden');
    } else {
        chartImg.src = '';
        chartImg.classList.add('hidden');
        chartNoImg.classList.remove('hidden');
    }

    const rrImg = document.getElementById('rep-rr-img');
    const rrNoImg = document.getElementById('rep-rr-noimg');

    if (trade.rrImg && trade.rrImg.length > 50) {
        rrImg.src = trade.rrImg;
        rrImg.classList.remove('hidden');
        rrNoImg.classList.add('hidden');
    } else {
        rrImg.src = '';
        rrImg.classList.add('hidden');
        rrNoImg.classList.remove('hidden');
    }

    const rulesListContainer = document.getElementById('rep-rules-list');
    if (rulesListContainer) {
        rulesListContainer.innerHTML = "";
        if (trade.rulesFollowed && trade.rulesFollowed.length > 0) {
            trade.rulesFollowed.forEach((rule) => {
                rulesListContainer.innerHTML += `
                <li class="flex items-start gap-2.5 bg-white dark:bg-slate-800 p-3 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-2xs">
                    <span class="bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full p-0.5">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                    </span>
                    <span class="text-xs font-bold text-slate-700 dark:text-slate-300">${rule}</span>
                </li>`;
            });
        } else {
            rulesListContainer.innerHTML = `<li class="italic text-slate-400 text-xs">No rule checklist recorded.</li>`;
        }
    }

    const modal = document.getElementById('tradeReportModal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

window.closeTradeReport = function() {
    const modal = document.getElementById('tradeReportModal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');

    const audioPlayer = document.getElementById('rep-audio-player');
    if (audioPlayer) {
        audioPlayer.pause();
    }
};

window.downloadReportImage = function() {
    const reportEl = document.getElementById('capture-trade-report');
    if (!reportEl) return;

    window.showToast?.("Capturing ticket... 📸");

    const isDark = document.documentElement.classList.contains('dark');

    html2canvas(reportEl, {
        scale: 2,
        width: 720,
        windowWidth: 1200,
        backgroundColor: isDark ? '#1f2937' : '#ffffff',
        useCORS: true,
        logging: false,
        onclone: (clonedDoc) => {
            const clonedReport = clonedDoc.getElementById('capture-trade-report');
            if (!clonedReport) return;

            const stage = clonedDoc.createElement('div');
            stage.style.width = '720px';
            stage.style.padding = '0';
            stage.style.background = isDark ? '#1f2937' : '#ffffff';
            stage.style.boxSizing = 'border-box';

            clonedReport.parentNode.insertBefore(stage, clonedReport);
            stage.appendChild(clonedReport);

            clonedReport.style.width = '100%';
            clonedReport.style.maxWidth = '100%';
            clonedReport.style.margin = '0';
            clonedReport.style.padding = '28px';
            clonedReport.style.borderRadius = '24px';
            clonedReport.style.border = 'none';
            clonedReport.style.boxShadow = 'none';
            clonedReport.style.backgroundColor = isDark ? '#1f2937' : '#ffffff';

            const closeBtn = clonedDoc.getElementById('close-report-btn');
            if (closeBtn) closeBtn.style.display = 'none';

            const btnRow = clonedDoc.getElementById('report-action-buttons');
            if (btnRow) btnRow.style.display = 'none';

            const rulesList = clonedDoc.getElementById('rep-rules-list');
            const rulesBox = rulesList
                ? rulesList.closest('div.rounded-2xl') || rulesList.parentElement
                : null;
            if (rulesBox) rulesBox.style.display = 'none';

            const stratEl = clonedDoc.getElementById('rep-strat');
            if (stratEl) {
                stratEl.classList.remove('truncate');
                stratEl.style.whiteSpace = 'normal';
                stratEl.style.overflow = 'visible';
                stratEl.style.lineHeight = '1.3';
                stratEl.style.display = 'block';
            }

            const assetEl = clonedDoc.getElementById('rep-asset');
            if (assetEl && assetEl.parentElement) {
                assetEl.parentElement.classList.remove('truncate');
                assetEl.parentElement.style.whiteSpace = 'normal';
                assetEl.parentElement.style.overflow = 'visible';
                assetEl.parentElement.style.lineHeight = '1.3';
                assetEl.parentElement.style.display = 'block';
            }

            // Aspect-ratio lock: no stretch on Chart & RR images
            ['rep-chart-img', 'rep-rr-img'].forEach((imgId) => {
                const img = clonedDoc.getElementById(imgId);
                if (!img || img.classList.contains('hidden')) return;
                const wrap = img.parentElement;
                if (wrap) {
                    wrap.style.display = 'flex';
                    wrap.style.alignItems = 'center';
                    wrap.style.justifyContent = 'center';
                    wrap.style.height = '230px';
                    wrap.style.padding = '8px';
                    wrap.style.overflow = 'hidden';
                }
                img.classList.remove('w-full', 'h-full', 'absolute', 'inset-0', 'object-contain');
                img.style.position = 'relative';
                img.style.width = 'auto';
                img.style.height = 'auto';
                img.style.maxWidth = '100%';
                img.style.maxHeight = '100%';
                img.style.objectFit = 'contain';
                img.style.display = 'block';
            });
        }
    }).then((canvas) => {
        const link = document.createElement('a');
        link.download = `Vault_Ticket_${new Date().getTime()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        window.showToast?.("Ticket Downloaded! ✅");
    }).catch(() => {
        window.showToast?.("Capture failed.", "error");
    });
};

async function buildCroppedSquareAvatar(rawSrc, size = 192) {
    const fallback = "https://api.dicebear.com/7.x/avataaars/svg?seed=trader";
    const src = (rawSrc || "").trim() || fallback;

    const loadImg = (url, useCors) => new Promise((resolve, reject) => {
        const img = new Image();
        if (useCors) img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
    });

    try {
        let dataUrl = src;
        if (!src.startsWith("data:image/")) {
            const res = await fetch(src, { mode: "cors" });
            if (res.ok) {
                const blob = await res.blob();
                dataUrl = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                });
            }
        }

        const img = await loadImg(dataUrl, true);
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return src;

        const sw = img.naturalWidth || img.width || size;
        const sh = img.naturalHeight || img.height || size;
        const side = Math.min(sw, sh);
        const sx = (sw - side) / 2;
        const sy = (sh - side) / 2;

        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        return canvas.toDataURL("image/png");
    } catch {
        return src;
    }
}

window.generateFlexCard = async function() {
    const flexCard = document.getElementById('capture-flex-card');
    const container = document.getElementById('flex-card-container');
    if (!flexCard || !container) return;

    const currentUserProfile = typeof window.getUserProfile === 'function'
        ? window.getUserProfile()
        : { pfp: "", username: "Trader" };

    const headerAvatarSrc = document.getElementById('header-avatar-img')?.src || "";
    const rawAvatarSrc = currentUserProfile.pfp || headerAvatarSrc || "https://api.dicebear.com/7.x/avataaars/svg?seed=trader";

    const flexAvatar = document.getElementById('flex-avatar');
    const flexUsername = document.getElementById('flex-username');
    const flexStrategy = document.getElementById('flex-strategy');

    if (flexAvatar) {
        const croppedSrc = await buildCroppedSquareAvatar(rawAvatarSrc, 192);
        flexAvatar.crossOrigin = "anonymous";
        flexAvatar.classList.add("shrink-0");
        flexAvatar.style.width = "96px";
        flexAvatar.style.height = "96px";
        flexAvatar.style.minWidth = "96px";
        flexAvatar.style.minHeight = "96px";
        flexAvatar.style.maxWidth = "96px";
        flexAvatar.style.maxHeight = "96px";
        flexAvatar.style.objectFit = "cover";
        flexAvatar.style.objectPosition = "center";
        flexAvatar.style.borderRadius = "9999px";
        flexAvatar.src = croppedSrc;
    }
    if (flexUsername) {
        flexUsername.innerText = currentUserProfile.username || "Trader";
    }
    if (flexStrategy) {
        flexStrategy.classList.remove('text-4xl', 'truncate', 'max-w-[300px]', 'max-w-[340px]');
        flexStrategy.classList.add('text-3xl', 'leading-snug', 'break-words', 'max-w-[420px]');
    }

    window.showToast?.("Generating Aesthetic Flex Card... 🌟");

    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';
    container.style.zIndex = '9999';
    container.style.opacity = '1';

    const resetContainer = () => {
        container.style.top = '-9999px';
        container.style.left = '-9999px';
        container.style.zIndex = '-1';
        container.style.opacity = '0';
    };

    setTimeout(() => {
        html2canvas(flexCard, {
            scale: 1,
            width: 1080,
            height: 1080,
            windowWidth: 1080,
            windowHeight: 1080,
            backgroundColor: null,
            useCORS: true,
            logging: false
        }).then((canvas) => {
            resetContainer();

            const link = document.createElement('a');
            link.download = `Vault_Flex_${new Date().getTime()}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
            window.showToast?.("Flex Card Downloaded! 📸");
        }).catch(() => {
            resetContainer();
            window.showToast?.("Flex card failed.", "error");
        });
    }, 350);
};

window.downloadExcel = function() {
    const globalTradesCache = typeof window.getTradesCache === 'function' ? window.getTradesCache() : [];
    const noTradingDates = window.noTradingDaysList || [];

    if (globalTradesCache.length === 0 && noTradingDates.length === 0) {
        window.showToast("No trades found to export!", "error");
        return;
    }

    window.showToast("Generating Excel file... ⏳");

    let excelData = globalTradesCache.map(t => ({
        Date: t.date || "-",
        Asset: t.asset || "XAUUSD",
        Strategy: t.strategy || "-",
        Direction: t.direction === 'sell' ? 'SELL' : 'BUY',
        Emotion: t.emotion || "Neutral",
        Lot_Size: t.lotSize || "-",
        Entry: t.entry || "-",
        Stop_Loss: t.sl || "-",
        Take_Profit: t.tp || "-",
        Exit_Price: t.exitPrice || "-",
        Exit_Reason: t.exitReason || "-",
        Net_PL_Amount: t.amount || 0,
        Rules_Followed: t.rulesFollowed ? t.rulesFollowed.join(", ") : "-"
    }));

    noTradingDates.forEach(dateStr => {
        excelData.push({
            Date: dateStr,
            Asset: "No Trading Day",
            Strategy: "-",
            Direction: "-",
            Emotion: "-",
            Lot_Size: "-",
            Entry: "-",
            Stop_Loss: "-",
            Take_Profit: "-",
            Exit_Price: "-",
            Exit_Reason: "-",
            Net_PL_Amount: "-",
            Rules_Followed: "-"
        });
    });

    excelData.sort((a, b) => new Date(b.Date) - new Date(a.Date));

    setTimeout(() => {
        const worksheet = XLSX.utils.json_to_sheet(excelData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Trades Report");
        XLSX.writeFile(workbook, "Vault_Audit.xlsx");
    }, 500);
};

window.downloadPDF = async function() {
    const globalTradesCache = typeof window.getTradesCache === 'function' ? window.getTradesCache() : [];
    if (globalTradesCache.length === 0) {
        window.showToast("No trades found to export!", "error");
        return;
    }

    window.showToast("Generating PDF Report, please wait... ⏳");

    setTimeout(async () => {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        const getAspectRatio = (dataUrl) => {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve(img.height / img.width);
                img.onerror = () => resolve(0.75);
                img.src = dataUrl;
            });
        };

        doc.setFontSize(18);
        doc.setFont("helvetica", "bold");
        doc.text("Trade Vault Pro - Master Audit", 14, 20);

        let yPos = 30;

        for (let i = 0; i < globalTradesCache.length; i++) {
            const t = globalTradesCache[i];

            if (yPos > 240) {
                doc.addPage();
                yPos = 20;
            }

            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(30, 41, 59);
            doc.text(`Trade #${i + 1} | Date: ${t.date || '-'} | Asset: ${t.asset || 'XAUUSD'} | Strategy: ${t.strategy || '-'}`, 14, yPos);

            yPos += 7;
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(0, 0, 0);

            const dirLabel = t.direction === 'sell' ? 'SELL' : 'BUY';
            const plText = (t.amount >= 0 ? '+$' : '-$') + Math.abs(t.amount);
            doc.text(`Direction: ${dirLabel} | Emotion: ${t.emotion || '-'} | Net P/L: ${plText}`, 14, yPos);

            yPos += 6;
            doc.text(`Entry: ${t.entry || '-'} | SL: ${t.sl || '-'} | TP: ${t.tp || '-'}`, 14, yPos);

            yPos += 6;
            doc.text(`Exit Price: ${t.exitPrice || '-'} | Reason: ${t.exitReason || '-'}`, 14, yPos);

            yPos += 10;
            let maxImgWidth = 85;
            let height1 = 0;
            let height2 = 0;
            let hasImages = false;

            if (t.chartImg && t.chartImg.includes("data:image")) {
                doc.setFont("helvetica", "bold");
                doc.text("Chart Screenshot:", 14, yPos);
                try {
                    const ratio = await getAspectRatio(t.chartImg);
                    height1 = maxImgWidth * ratio;
                    doc.addImage(t.chartImg, 14, yPos + 3, maxImgWidth, height1);
                    hasImages = true;
                } catch (e) {}
            }

            if (t.rrImg && t.rrImg.includes("data:image")) {
                doc.setFont("helvetica", "bold");
                doc.text("RR Target Box:", 105, yPos);
                try {
                    const ratio = await getAspectRatio(t.rrImg);
                    height2 = maxImgWidth * ratio;
                    doc.addImage(t.rrImg, 105, yPos + 3, maxImgWidth, height2);
                    hasImages = true;
                } catch (e) {}
            }

            if (hasImages) {
                yPos += Math.max(height1, height2) + 15;
            } else {
                yPos += 5;
            }

            doc.setDrawColor(200, 200, 200);
            doc.line(14, yPos, 196, yPos);
            yPos += 10;
        }
        doc.save("Vault_Audit.pdf");
        window.showToast("PDF Downloaded Successfully! ✅");
    }, 500);
};

window.sendWeeklyReportEmail = async function() {
    const globalTradesCache = typeof window.getTradesCache === 'function' ? window.getTradesCache() : [];
    const currentLoggedInUser = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : "";
    window.showToast("Sending email... ⏳");
    let totalPl = globalTradesCache.reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
    let messageBody = `Weekly Trading Report for ${currentLoggedInUser}\nTotal Trades: ${globalTradesCache.length}\nNet P/L: $${totalPl.toFixed(2)}`;

    const formData = new FormData();
    formData.append("access_key", WEB3FORMS_KEY);
    formData.append("subject", "Trade Vault - Performance Report");
    formData.append("email", "fxarjun812@gmail.com");
    formData.append("message", messageBody);

    try {
        const response = await fetch("https://api.web3forms.com/submit", { method: "POST", body: formData });
        const data = await response.json();
        if (data.success) {
            window.showToast("Report sent to Inbox! ✅");
        } else {
            window.showToast("Error: " + data.message, "error");
        }
    } catch (e) {
        window.showToast("Network error: " + e.message, "error");
    }
};

function extractNoteTextFromStorageValue(raw) {
    if (!raw) return "";
    const trimmed = String(raw).trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed);
            return String(parsed.note || parsed.text || parsed.content || "").trim();
        } catch {
            return trimmed;
        }
    }
    return trimmed;
}

// 100% Read-Only Book-Style Daily Notes PDF (A5, Month-wise Chapters)
window.exportNotesBookPdf = async function() {
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) {
        window.showToast?.("jsPDF library load nahi hui!", "error");
        return;
    }

    const user = typeof window.getCurrentUser === 'function' ? window.getCurrentUser() : '';
    const profile = typeof window.getUserProfile === 'function' ? window.getUserProfile() : {};
    const traderName = (profile?.username || "Fx_arjun").toUpperCase();
    const activeAccountId = profile?.activeAccountId || "main";

    const notesMap = new Map();
    try {
        if (db && user) {
            const snap = await getDocs(
                query(collection(db, "daily_notes"), where("userEmail", "==", user))
            );
            snap.forEach((d) => {
                const data = d.data() || {};
                const noteText = String(data.note || data.text || data.content || "").trim();
                const dateKey = data.date || "";
                if (dateKey && noteText && (!data.accountId || data.accountId === activeAccountId)) {
                    notesMap.set(dateKey, noteText);
                }
            });
        }
    } catch (e) {
        console.error("Notes Book Firestore read error:", e);
        window.showToast?.("Notes read error: " + e.message, "error");
        return;
    }

    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (k.startsWith("tv_note_") || k.startsWith("dailyNote")) {
            const datePart = k.replace(/^tv_note_/, "").replace(/^dailyNote_?/, "");
            const val = extractNoteTextFromStorageValue(localStorage.getItem(k));
            if (datePart && val && !notesMap.has(datePart)) notesMap.set(datePart, val);
        }
    }

    const entries = Array.from(notesMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, text]) => ({ date, text }));

    if (entries.length === 0) {
        window.showToast?.("Export karne ke liye koi daily notes nahi mile!", "error");
        return;
    }

    const chapters = {};
    entries.forEach((e) => {
        const dt = new Date(e.date);
        const label = Number.isNaN(dt.getTime())
            ? "General Notes"
            : dt.toLocaleString("en-IN", { month: "long", year: "numeric" });
        if (!chapters[label]) chapters[label] = [];
        chapters[label].push(e);
    });

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
    const pageW = 148;
    const pageH = 210;
    const marginL = 16;
    const marginR = 14;
    const contentW = pageW - marginL - marginR;

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, pageH, "F");

    doc.setDrawColor(212, 175, 55);
    doc.setLineWidth(0.6);
    doc.rect(10, 10, pageW - 20, pageH - 20);

    doc.setTextColor(212, 175, 55);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("TRADE VAULT PRO", pageW / 2, 68, { align: "center" });

    doc.setTextColor(226, 232, 240);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text("THE PRIVATE TRADING NOTES & JOURNAL", pageW / 2, 78, { align: "center" });

    doc.setTextColor(212, 175, 55);
    doc.setFontSize(10);
    doc.text(`${traderName}  •  MASTER VAULT EDITION`, pageW / 2, 90, { align: "center" });

    const firstDate = entries[0].date;
    const lastDate = entries[entries.length - 1].date;
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(8.5);
    doc.text(`${firstDate}  to  ${lastDate}`, pageW / 2, 176, { align: "center" });
    doc.text(`Total Entries: ${entries.length}`, pageW / 2, 183, { align: "center" });

    const chapterNames = Object.keys(chapters);
    const drawPageChrome = (chapterTitle) => {
        doc.setFillColor(250, 248, 242);
        doc.rect(0, 0, pageW, pageH, "F");
        doc.setTextColor(100, 116, 139);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.text(chapterTitle.toUpperCase(), marginL, 12);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.line(marginL, 14, pageW - marginR, 14);
    };

    chapterNames.forEach((chapterTitle, cIdx) => {
        doc.addPage();
        drawPageChrome(`Chapter ${cIdx + 1}: ${chapterTitle}`);
        let y = 24;

        chapters[chapterTitle].forEach((entry) => {
            const lines = doc.splitTextToSize(entry.text, contentW);
            const blockH = 12 + lines.length * 5.2;

            if (y + blockH > pageH - 18) {
                doc.addPage();
                drawPageChrome(`Chapter ${cIdx + 1}: ${chapterTitle}`);
                y = 24;
            }

            doc.setTextColor(15, 23, 42);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(10.5);
            doc.text(entry.date, marginL, y);
            y += 5.5;

            doc.setTextColor(51, 65, 85);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            doc.text(lines, marginL, y);
            y += lines.length * 5.2 + 4;

            doc.setDrawColor(226, 232, 240);
            doc.line(marginL, y, pageW - marginR, y);
            y += 7;
        });
    });

    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 2; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setTextColor(148, 163, 184);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.text(`Page ${p - 1} of ${totalPages - 1}`, pageW - marginR, pageH - 9, { align: "right" });
    }

    doc.save(`Trade_Vault_Notes_Book_${new Date().toISOString().slice(0, 10)}.pdf`);
    window.showToast?.("Book-Style Notes PDF exported!");
};
