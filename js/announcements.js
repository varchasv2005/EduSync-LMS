// ─── announcements.js ────────────────────────────────────────────────────────
// Announcements module: publish and load announcements categorized by type.

import { db, collection, getDocs, addDoc, query, where, orderBy, limit } from "./firebase.js";
import { escapeHTML } from "./utils.js";

export async function publishAnnouncement(announcement) {
    await addDoc(collection(db, "announcements"), {
        ...announcement,
        createdAt: Date.now()
    });
}

export async function getAnnouncementsList(category = "") {
    let q;
    if (category) {
        q = query(
            collection(db, "announcements"),
            where("category", "==", category)
        );
    } else {
        q = collection(db, "announcements");
    }
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
    // Sort desc by createdAt
    return list.sort((a, b) => b.createdAt - a.createdAt);
}

// Render dynamic notices on student/teacher dashboards
export async function renderDashboardAnnouncements() {
    const feed = document.getElementById("dashboardAnnouncementsFeed");
    if (!feed) return;

    const list = await getAnnouncementsList();
    if (list.length === 0) {
        feed.innerHTML = `<div class="card" style="text-align:center; padding:15px; color:var(--text-muted);">No notifications posted.</div>`;
        return;
    }

    let html = "";
    list.slice(0, 10).forEach(a => {
        let catColor = "var(--primary)";
        if (a.category === "Emergency") catColor = "var(--danger)";
        else if (a.category === "Placement") catColor = "#8b5cf6"; // Violet
        else if (a.category === "Scholarship") catColor = "var(--success)";

        html += `
            <div class="card" style="border-left: 4px solid ${catColor}; margin-bottom: 12px; padding: 14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                    <span style="font-size:0.75rem; font-weight:700; color:${catColor}; text-transform:uppercase; letter-spacing:0.04em;">${escapeHTML(a.category)} Notice</span>
                    <small class="text-muted" style="font-size:0.75rem;">${new Date(a.createdAt).toLocaleDateString()} ${new Date(a.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</small>
                </div>
                <h4 style="margin: 0 0 6px 0; font-size: 1rem;">${escapeHTML(a.title)}</h4>
                <p style="margin: 0; font-size:0.88rem; color:var(--text); line-height: 1.4;">${escapeHTML(a.message)}</p>
                <small class="text-muted" style="display:block; margin-top:8px; font-size:0.72rem; text-align:right;">Posted by: ${escapeHTML(a.postedBy || "Management")}</small>
            </div>
        `;
    });
    feed.innerHTML = html;
}

// Admin / Teacher Announcement Editor Form
export async function renderAnnouncementEditor() {
    const editor = document.getElementById("announcementEditorBox");
    if (!editor) return;

    window.submitCreateAnnouncement = async function(e) {
        e.preventDefault();
        const title = document.getElementById("noticeTitleInput").value.trim();
        const category = document.getElementById("noticeCategorySelect").value;
        const message = document.getElementById("noticeMessageText").value.trim();

        const userRole = localStorage.getItem("userRole");
        const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));
        const postedBy = userRole === "admin" ? "Administrator" : (teacher ? `Prof. ${teacher.name}` : "Faculty");

        if (!title || !category || !message) {
            alert("Please fill in all announcement fields.");
            return;
        }

        try {
            const pubBtn = document.getElementById("publishNoticeBtn");
            pubBtn.textContent = "Publishing Notice...";
            pubBtn.disabled = true;

            await publishAnnouncement({
                title,
                category,
                message,
                postedBy
            });

            alert("Notice published successfully!");
            document.getElementById("announcementForm").reset();
            window.location.reload();
        } catch (err) {
            alert("Error publishing: " + err.message);
        } finally {
            const pubBtn = document.getElementById("publishNoticeBtn");
            pubBtn.textContent = "Publish Notice";
            pubBtn.disabled = false;
        }
    };

    const form = document.getElementById("announcementForm");
    if (form) form.addEventListener("submit", submitCreateAnnouncement);
}

// Auto-run view handlers
if (document.getElementById("dashboardAnnouncementsFeed")) {
    renderDashboardAnnouncements();
}
if (document.getElementById("announcementEditorBox")) {
    renderAnnouncementEditor();
}
