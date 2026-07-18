// ─── navigation.js ──────────────────────────────────────────────────────────
// Dynamic top navigation bar builder to prevent visual congestion on student & teacher dashboards.

export function initNavigation() {
    const controls = document.getElementById("topControls");
    if (!controls) return;

    const role = localStorage.getItem("userRole");
    // If not logged in, or is admin, we don't need a dynamic menu
    if (!role || role === "admin") return;

    // Build the brand area
    const brandHtml = `
        <div class="nav-brand" style="display:flex; align-items:center; gap:8px; margin-right:16px; cursor:pointer;" onclick="window.location.href='${role}-dashboard.html'">
            <img src="assets/edusync-logo.svg" alt="EduSync Logo" style="width:28px; height:28px;">
            <span style="font-family:'Plus Jakarta Sans', sans-serif; font-weight:700; font-size:1.05rem; letter-spacing:-0.02em; background:linear-gradient(135deg, var(--primary), var(--primary-hover)); -webkit-background-clip:text; -webkit-text-fill-color:transparent;">EduSync</span>
        </div>
    `;

    let linksHtml = "";
    
    if (role === "student") {
        linksHtml = `
            <button type="button" onclick="window.location.href='student-dashboard.html'">Dashboard</button>
            <button type="button" onclick="window.location.href='student-assignments.html'">Assignments</button>
            <button type="button" onclick="window.location.href='exam-management.html'">Grades</button>
            <button type="button" onclick="window.location.href='student-messages.html'">Messages</button>
            
            <!-- Portals Dropdown -->
            <div class="nav-dropdown">
                <button type="button" class="dropdown-trigger">
                    More Portals <span style="font-size:0.75rem; opacity:0.7;">▼</span>
                </button>
                <div class="dropdown-menu">
                    <a href="student-profile.html">My Profile</a>
                    <a href="student-attendance.html">Attendance</a>
                    <a href="timetable-management.html">Timetable</a>
                    <a href="fee-dashboard.html">Fees Dashboard</a>
                    <a href="student-leaves.html">Leave Panel</a>
                    <a href="library-management.html">Library Catalog</a>
                    <a href="student-placements.html">Placements</a>
                    <a href="student-chat.html">Chat Room</a>
                </div>
            </div>
        `;
    } else if (role === "teacher") {
        linksHtml = `
            <button type="button" onclick="window.location.href='teacher-dashboard.html'">Dashboard</button>
            <button type="button" onclick="window.location.href='teacher-select-assignment.html'">Class Assignments</button>
            <button type="button" onclick="window.location.href='exam-management.html'">Upload Grades</button>
            <button type="button" onclick="window.location.href='teacher-attendance.html'">Mark Attendance</button>
            
            <!-- Portals Dropdown -->
            <div class="nav-dropdown">
                <button type="button" class="dropdown-trigger">
                    More Portals <span style="font-size:0.75rem; opacity:0.7;">▼</span>
                </button>
                <div class="dropdown-menu">
                    <a href="teacher-profile-erp.html">My Profile</a>
                    <a href="timetable-management.html">Timetable</a>
                    <a href="admin-leaves.html">Leave Applications</a>
                    <a href="teacher-chat.html">Chat Room</a>
                </div>
            </div>
        `;
    }

    const utilityHtml = `
        <button type="button" onclick="logout()" style="order:12;">Logout</button>
        <button type="button" id="themeButton" onclick="toggleTheme()" title="Toggle theme" style="order:11;">◐</button>
    `;

    // Overwrite old static buttons
    controls.innerHTML = brandHtml + linksHtml + utilityHtml;

    // Attach Dropdown Trigger Listeners
    const dropdown = controls.querySelector(".nav-dropdown");
    if (dropdown) {
        const trigger = dropdown.querySelector(".dropdown-trigger");
        const menu = dropdown.querySelector(".dropdown-menu");

        trigger.addEventListener("click", (e) => {
            e.stopPropagation();
            menu.style.display = menu.style.display === "none" || menu.style.display === "" ? "flex" : "none";
        });

        // Get current filename path
        const currentPath = window.location.pathname.split("/").pop() || `${role}-dashboard.html`;
        
        // Highlight primary buttons
        const mainButtons = controls.querySelectorAll("button[onclick]");
        mainButtons.forEach(btn => {
            const clickAttr = btn.getAttribute("onclick");
            if (clickAttr && clickAttr.includes(currentPath)) {
                btn.style.color = "var(--primary)";
                btn.style.backgroundColor = "var(--primary-soft)";
                btn.style.fontWeight = "600";
            }
        });

        // Highlight dropdown items
        const menuItems = menu.querySelectorAll("a");
        menuItems.forEach(item => {
            const href = item.getAttribute("href");
            if (href === currentPath) {
                item.style.color = "var(--primary)";
                item.style.backgroundColor = "var(--primary-soft)";
                item.style.fontWeight = "600";
                
                // Highlight parent dropdown trigger
                trigger.style.color = "var(--primary)";
                trigger.style.fontWeight = "600";
            }
            
            // Add custom hover styling
            item.addEventListener("mouseenter", () => {
                if (item.getAttribute("href") !== currentPath) {
                    item.style.backgroundColor = "var(--surface-hover)";
                    item.style.color = "var(--text)";
                }
            });
            item.addEventListener("mouseleave", () => {
                if (item.getAttribute("href") !== currentPath) {
                    item.style.backgroundColor = "transparent";
                    item.style.color = "var(--text-muted)";
                }
            });
        });

        document.addEventListener("click", () => {
            menu.style.display = "none";
        });
        menu.style.display = "none";
    }
}

// Auto-run immediately
initNavigation();
