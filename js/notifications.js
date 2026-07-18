// ─── notifications.js ────────────────────────────────────────────────────────
// Notifications module: real-time notification hub for assignment notices, grades, and fee dates.

import { db, collection, query, where, onSnapshot } from "./firebase.js";
import { escapeHTML } from "./utils.js";

export function initRealTimeNotifications() {
    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) return;

    // Create a notification container if not exists on the header controls
    const controls = document.getElementById("topControls");
    if (!controls) return;

    let bell = document.getElementById("erpNotificationBell");
    if (!bell) {
        const bellWrapper = document.createElement("div");
        bellWrapper.id = "erpNotificationWrapper";
        bellWrapper.style.position = "relative";
        bellWrapper.style.display = "inline-block";
        bellWrapper.style.marginRight = "10px";

        bellWrapper.innerHTML = `
            <button type="button" id="erpNotificationBell" style="background:var(--primary-soft); color:var(--primary); border:1px solid rgba(79, 70, 229, 0.3); min-width:38px; width:38px; border-radius:50%; padding:0; font-size:1.1rem; position:relative; cursor:pointer; transition: transform 0.2s ease, background-color 0.2s ease;">
                🔔
                <span id="erpNotificationBadge" style="display:none; position:absolute; top:-2px; right:-2px; background:var(--danger); color:white; font-size:0.65rem; font-weight:700; width:16px; height:16px; border-radius:50%; display:grid; place-items:center; border:2px solid var(--surface);">0</span>
            </button>
            <div id="erpNotificationDropdown" style="display:none; position:absolute; top:46px; right:0; background:var(--surface); border:1px solid var(--border); width:280px; border-radius:var(--radius); box-shadow:var(--shadow); z-index:999; max-height:360px; overflow-y:auto; padding:10px;">
                <h4 style="margin: 0 0 10px 0; font-size:0.9rem; border-bottom:1px solid var(--border); padding-bottom:6px;">Notifications</h4>
                <div id="erpNotificationList" style="display:flex; flex-direction:column; gap:8px;">
                    <div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:15px 0;">No new notifications.</div>
                </div>
            </div>
        `;
        controls.insertBefore(bellWrapper, controls.firstChild);

        // Toggle dropdown open/close
        bell = document.getElementById("erpNotificationBell");
        const dropdown = document.getElementById("erpNotificationDropdown");
        bell.addEventListener("click", (e) => {
            e.stopPropagation();
            dropdown.style.display = dropdown.style.display === "none" ? "block" : "none";
            // Clear badge count
            const badge = document.getElementById("erpNotificationBadge");
            badge.style.display = "none";
            badge.textContent = "0";
        });

        document.addEventListener("click", () => {
            dropdown.style.display = "none";
        });
        dropdown.addEventListener("click", (e) => e.stopPropagation());
    }

    const notificationList = [];
    const updateBadgeUI = () => {
        const badge = document.getElementById("erpNotificationBadge");
        const listDiv = document.getElementById("erpNotificationList");
        const feedDiv = document.getElementById("dashboardNotificationsFeed");
        
        if (notificationList.length > 0) {
            badge.style.display = "grid";
            badge.textContent = notificationList.length;
            
            let listHtml = "";
            let feedHtml = "";
            
            notificationList.forEach(n => {
                listHtml += `
                    <div style="font-size:0.78rem; padding:8px; border-radius:var(--radius-sm); background:var(--surface-soft); border-left:3px solid ${n.color};">
                        <div style="font-weight:600; display:flex; justify-content:space-between; margin-bottom:2px;">
                            <span>${escapeHTML(n.title)}</span>
                            <small class="text-muted" style="font-size:0.65rem;">${n.time}</small>
                        </div>
                        <div style="color:var(--text); line-height:1.2;">${escapeHTML(n.message)}</div>
                    </div>
                `;
                
                feedHtml += `
                    <div class="card" style="border-left: 4px solid ${n.color}; margin-bottom: 12px; padding: 14px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 4px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-size:0.75rem; font-weight:700; color:${n.color}; text-transform:uppercase; letter-spacing:0.04em;">${escapeHTML(n.title)}</span>
                            <small class="text-muted" style="font-size:0.75rem;">${n.time}</small>
                        </div>
                        <p style="margin: 0; font-size:0.88rem; color:var(--text); line-height: 1.4;">${escapeHTML(n.message)}</p>
                    </div>
                `;
            });
            
            listDiv.innerHTML = listHtml;
            if (feedDiv) feedDiv.innerHTML = feedHtml;
        } else {
            badge.style.display = "none";
            const noNotifHtml = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:15px 0;">No new notifications.</div>`;
            listDiv.innerHTML = noNotifHtml;
            if (feedDiv) {
                feedDiv.innerHTML = `
                    <div class="card" style="text-align:center; padding:20px; color:var(--text-muted); border:1px dashed var(--border); background:transparent;">
                        No recent activity alerts.
                    </div>
                `;
            }
        }
    };

    // 1. Listen for new Announcements
    onSnapshot(collection(db, "announcements"), (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === "added") {
                const data = change.doc.data();
                // Only alert if within last 1 hour
                if (Date.now() - data.createdAt < 3600000) {
                    notificationList.unshift({
                        title: `${data.category || "General"} Notice`,
                        message: data.title,
                        color: data.category === "Emergency" ? "var(--danger)" : "var(--primary)",
                        time: new Date(data.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
                    });
                    updateBadgeUI();
                }
            }
        });
    });

    // 2. Listen for student attendance updates
    const qAttend = query(collection(db, "attendance"), where("studentId", "==", student.id));
    onSnapshot(qAttend, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === "added" || change.type === "modified") {
                const data = change.doc.data();
                if (Date.now() - (data.lastUpdated || data.createdAt) < 3600000) {
                    notificationList.unshift({
                        title: "Attendance Logged",
                        message: `Marked ${data.status} for ${data.date}`,
                        color: data.status === "Present" ? "var(--success)" : "var(--danger)",
                        time: "Just now"
                    });
                    updateBadgeUI();
                }
            }
        });
    });

    // 3. Listen for student exam grades updates
    const qGrades = query(collection(db, "examMarks"), where("studentId", "==", student.id));
    onSnapshot(qGrades, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === "added" || change.type === "modified") {
                const data = change.doc.data();
                if (Date.now() - (data.lastUpdated || data.createdAt) < 3600000) {
                    notificationList.unshift({
                        title: "Grades Published",
                        message: `${data.examName || "Exam"} - Grade ${data.grade} in Subject`,
                        color: data.grade === "F" ? "var(--danger)" : "var(--success)",
                        time: "Just now"
                    });
                    updateBadgeUI();
                }
            }
        });
    });

    // 4. Listen for leave applications status updates
    const qLeaves = query(collection(db, "leaves"), where("studentId", "==", student.id));
    onSnapshot(qLeaves, (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            if (change.type === "modified") {
                const data = change.doc.data();
                if (Date.now() - (data.lastUpdated || data.createdAt) < 3600000) {
                    notificationList.unshift({
                        title: "Leave Status Update",
                        message: `Your leave request status is now: ${data.status}`,
                        color: data.status === "Approved" ? "var(--success)" : "var(--danger)",
                        time: "Just now"
                    });
                    updateBadgeUI();
                }
            }
        });
    });
}

// Auto-run on load
initRealTimeNotifications();
