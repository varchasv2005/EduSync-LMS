// ─── theme.js ──────────────────────────────────────────────────────────────
// Dark/light theme toggle, used on every page via the ◐ button.
// No Firebase dependency, so this module is entirely self-contained.

// ─── Theme toggle ─────────────────────────────────────────────────────────────
function toggleTheme() {
    document.body.classList.toggle("dark-mode");
    const themeButton = document.getElementById("themeButton");
    if (document.body.classList.contains("dark-mode")) {
        localStorage.setItem("theme", "dark");
        if (themeButton) themeButton.textContent = "◑";
    } else {
        localStorage.setItem("theme", "light");
        if (themeButton) themeButton.textContent = "◐";
    }
}

// Apply saved theme on page load
(function applyTheme() {
    const savedTheme = localStorage.getItem("theme");
    const themeButton = document.getElementById("themeButton");
    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");
        if (themeButton) themeButton.textContent = "◑";
    } else {
        if (themeButton) themeButton.textContent = "◐";
    }
})();

// ─── Expose for inline onclick="toggleTheme()" ────────────────────────────────
window.toggleTheme = toggleTheme;
