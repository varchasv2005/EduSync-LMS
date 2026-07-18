// ─── globalsearch.js ────────────────────────────────────────────────────────
// Global Search module: index and lookup students, teachers, subjects, courses, and assignments.

import { db, collection, getDocs } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { students, loadStudents } from "./students.js";
import { teachers } from "./teachers.js";
import { courses, loadCourses } from "./courses.js";
import { sections, loadSections } from "./sections.js";
import { subjects, loadSubjects } from "./subjects.js";

export function initGlobalSearch() {
    const header = document.getElementById("topControls");
    if (!header) return;

    // Create search bar input
    let searchWrapper = document.getElementById("erpGlobalSearchWrapper");
    if (!searchWrapper) {
        searchWrapper = document.createElement("div");
        searchWrapper.id = "erpGlobalSearchWrapper";
        searchWrapper.style.position = "relative";
        searchWrapper.style.marginRight = "15px";
        searchWrapper.style.flexGrow = "1";
        searchWrapper.style.maxWidth = "280px";

        searchWrapper.innerHTML = `
            <input type="text" id="erpGlobalSearchInput" placeholder="🔍 Search ERP Database..." style="padding: 7px 12px 7px 30px; font-size: 0.85rem; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface); color: var(--text); width: 100%;">
            <div id="erpGlobalSearchResults" style="display:none; position:absolute; top:42px; left:0; right:0; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); box-shadow:var(--shadow); max-height:360px; overflow-y:auto; z-index:1000; padding:10px;">
                <div id="erpSearchResultsList" style="display:flex; flex-direction:column; gap:8px;"></div>
            </div>
        `;
        // Insert searchWrapper before the theme toggle or notifications
        const bellWrapper = document.getElementById("erpNotificationWrapper");
        if (bellWrapper) {
            header.insertBefore(searchWrapper, bellWrapper);
        } else {
            header.insertBefore(searchWrapper, header.firstChild);
        }

        const input = document.getElementById("erpGlobalSearchInput");
        const resultsDropdown = document.getElementById("erpGlobalSearchResults");
        const resultsList = document.getElementById("erpSearchResultsList");

        input.addEventListener("input", async () => {
            const queryText = input.value.trim().toLowerCase();
            if (queryText.length < 2) {
                resultsDropdown.style.display = "none";
                return;
            }

            // Load arrays
            await loadStudents();
            await loadCourses();
            await loadSections();
            await loadSubjects();
            
            const teacherSnap = await getDocs(collection(db, "teachers"));
            const teacherList = teacherSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            const assignSnap = await getDocs(collection(db, "studentAssignments"));
            const assignmentList = assignSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            const results = [];

            // Search Students
            students.forEach(s => {
                if (s.name.toLowerCase().includes(queryText) || s.id.toLowerCase().includes(queryText) || s.email.toLowerCase().includes(queryText)) {
                    results.push({ category: "Student", title: s.name, subtitle: `ID: ${s.id}`, link: `student-list.html?search=${s.id}` });
                }
            });

            // Search Teachers
            teacherList.forEach(t => {
                if (t.name.toLowerCase().includes(queryText) || t.id.toLowerCase().includes(queryText) || t.email.toLowerCase().includes(queryText)) {
                    results.push({ category: "Teacher", title: t.name, subtitle: `ID: ${t.id}`, link: `teacher-management.html` });
                }
            });

            // Search Subjects
            subjects.forEach(sub => {
                if (sub.name.toLowerCase().includes(queryText) || sub.code.toLowerCase().includes(queryText)) {
                    results.push({ category: "Subject", title: sub.name, subtitle: `Code: ${sub.code}`, link: `subject-management.html` });
                }
            });

            // Search Courses
            courses.forEach(c => {
                if (c.name.toLowerCase().includes(queryText)) {
                    results.push({ category: "Course", title: c.name, subtitle: `Type: Academic`, link: `course-management.html` });
                }
            });

            // Search Assignments
            assignmentList.forEach(a => {
                if (a.title && a.title.toLowerCase().includes(queryText)) {
                    results.push({ category: "Assignment", title: a.title, subtitle: `Course: ${a.courseId || ""}`, link: `student-assignments.html` });
                }
            });

            // Render Results
            if (results.length === 0) {
                resultsList.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:10px 0;">No matching records found.</div>`;
            } else {
                let html = "";
                results.slice(0, 15).forEach(r => {
                    html += `
                        <div onclick="window.location.href='${r.link}'" style="cursor:pointer; padding:6px 8px; border-radius:var(--radius-sm); transition:background-color 0.15s;" onmouseover="this.style.backgroundColor='var(--surface-soft)'" onmouseout="this.style.backgroundColor='transparent'">
                            <span style="font-size:0.65rem; font-weight:700; color:var(--primary); text-transform:uppercase; display:block;">${r.category}</span>
                            <strong style="font-size:0.85rem; color:var(--text);">${escapeHTML(r.title)}</strong>
                            <span style="font-size:0.75rem; color:var(--text-muted); display:block;">${escapeHTML(r.subtitle)}</span>
                        </div>
                    `;
                });
                resultsList.innerHTML = html;
            }
            resultsDropdown.style.display = "block";
        });

        // Hide results dropdown on document click
        document.addEventListener("click", () => {
            resultsDropdown.style.display = "none";
        });
        resultsDropdown.addEventListener("click", (e) => e.stopPropagation());
    }
}

// Boot search controls
initGlobalSearch();
