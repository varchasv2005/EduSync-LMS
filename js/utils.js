// ─── utils.js ──────────────────────────────────────────────────────────────
// Small stateless helper functions shared across every page. No Firebase or
// DOM state lives here on purpose, so any module can import from it safely.

// ─── HTML Escaping Helper (Prevents XSS Injection) ───────────────────────────
export function escapeHTML(str) {
    if (!str) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// ─── Messaging date helper ────────────────────────────────────────────────────
export function getDateLabel(timestamp) {
    const messageDate = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const messageDay = messageDate.toDateString();
    if (messageDay === today.toDateString()) return "Today";
    if (messageDay === yesterday.toDateString()) return "Yesterday";

    return messageDate.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

// Safe check if time contains invalid timestamp
export function getTimeOnly(timestamp) {
    if (!timestamp) return "";
    return new Date(timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });
}
