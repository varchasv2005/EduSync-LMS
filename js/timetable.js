// ─── timetable.js ───────────────────────────────────────────────────────────
// Timetable module logic: configure schedules (admin) and view schedules (students & teachers).

import { db, collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { sections, loadSections } from "./sections.js";
import { courses, loadCourses } from "./courses.js";
import { subjects, loadSubjects } from "./subjects.js";
import { teachers, loadTeachers } from "./teachers.js";

export async function getTimetableBySection(sectionId) {
    const q = query(
        collection(db, "timetable"),
        where("sectionId", "==", sectionId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getTimetableByTeacher(teacherId) {
    const q = query(
        collection(db, "timetable"),
        where("teacherId", "==", teacherId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function saveTimetableEntry(entry) {
    const q = query(
        collection(db, "timetable"),
        where("sectionId", "==", entry.sectionId),
        where("day", "==", entry.day),
        where("timeSlot", "==", entry.timeSlot)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        await updateDoc(doc(db, "timetable", snap.docs[0].id), {
            ...entry,
            lastUpdated: Date.now()
        });
    } else {
        await addDoc(collection(db, "timetable"), {
            ...entry,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        });
    }
}

export async function deleteTimetableEntry(id) {
    await deleteDoc(doc(db, "timetable", id));
}

// Render student timetable widget/view
export async function renderStudentTimetable() {
    const tableContainer = document.getElementById("studentTimetableContainer");
    if (!tableContainer) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student || !student.sectionId) {
        tableContainer.innerHTML = `<div class="card" style="text-align:center; padding:15px;">No assigned section found.</div>`;
        return;
    }

    await Promise.all([loadSections(), loadCourses(), loadSubjects(), loadTeachers()]);

    const schedule = await getTimetableBySection(student.sectionId);
    renderScheduleGrid(tableContainer, schedule, true);
}

// Render teacher timetable widget/view
export async function renderTeacherTimetable() {
    const tableContainer = document.getElementById("teacherTimetableContainer");
    if (!tableContainer) return;

    const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));
    if (!teacher || !teacher.id) {
        tableContainer.innerHTML = `<div class="card" style="text-align:center; padding:15px;">No teacher details found.</div>`;
        return;
    }

    await Promise.all([loadSections(), loadCourses(), loadSubjects(), loadTeachers()]);

    const schedule = await getTimetableByTeacher(teacher.id);
    renderScheduleGrid(tableContainer, schedule, false);
}

// Helper to draw schedule grid
function renderScheduleGrid(container, schedule, isStudentView) {
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const slots = ["09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "14:00 - 15:00", "15:00 - 16:00"];

    let html = `
        <table>
            <thead>
                <tr>
                    <th>Day / Time</th>
                    ${slots.map(s => `<th>${s}</th>`).join("")}
                </tr>
            </thead>
            <tbody>
    `;

    days.forEach(d => {
        html += `<tr><td style="font-weight:600; background:var(--surface-soft);">${d}</td>`;
        slots.forEach(s => {
            const entry = schedule.find(item => item.day === d && item.timeSlot === s);
            if (entry) {
                const sub = subjects.find(sub => sub.id === entry.subjectId)?.name || entry.subjectId;
                const secondary = isStudentView
                    ? (teachers.find(t => t.id === entry.teacherId)?.name || entry.teacherId)
                    : (() => {
                        const sec = sections.find(sec => sec.id === entry.sectionId);
                        const crs = sec ? courses.find(c => c.id === sec.courseId) : null;
                        return sec ? `${crs ? crs.name : ""} Sem ${sec.semester} Sec ${sec.section}` : entry.sectionId;
                      })();
                const room = entry.room ? `[Room ${entry.room}]` : "";

                html += `
                    <td style="background:var(--primary-soft); text-align:center; font-size:0.85rem; padding: 6px;">
                        <strong>${escapeHTML(sub)}</strong><br>
                        <span class="text-muted" style="font-size:0.75rem;">${escapeHTML(secondary)} ${escapeHTML(room)}</span>
                    </td>
                `;
            } else {
                html += `<td style="text-align:center; color:var(--text-muted); font-size:0.75rem;">-</td>`;
            }
        });
        html += `</tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// Render timetable management (admin)
export async function renderAdminTimetablePage() {
    const adminContainer = document.getElementById("adminTimetableContainer");
    if (!adminContainer) return;

    await Promise.all([loadSections(), loadCourses(), loadSubjects(), loadTeachers()]);

    const selectSection = document.getElementById("timetableSectionSelect");
    const editArea = document.getElementById("timetableSetupGrid");

    if (selectSection && selectSection.options.length <= 1) {
        sections.forEach(sec => {
            const crs = courses.find(c => c.id === sec.courseId);
            const opt = document.createElement("option");
            opt.value = sec.id;
            opt.textContent = `${crs ? crs.name : "Unknown"} • Sem ${sec.semester} • Sec ${sec.section}`;
            selectSection.appendChild(opt);
        });
    }

    window.loadTimetableSetup = async function() {
        const secId = selectSection.value;
        if (!secId) {
            editArea.innerHTML = "";
            return;
        }

        const schedule = await getTimetableBySection(secId);
        
        const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const slots = ["09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "14:00 - 15:00", "15:00 - 16:00"];

        let html = `
            <h3>Configure Timetable Grid</h3>
            <table>
                <thead>
                    <tr>
                        <th>Day / Time</th>
                        ${slots.map(s => `<th>${s}</th>`).join("")}
                    </tr>
                </thead>
                <tbody>
        `;

        days.forEach(d => {
            html += `<tr><td style="font-weight:600; background:var(--surface-soft);">${d}</td>`;
            slots.forEach(s => {
                const entry = schedule.find(item => item.day === d && item.timeSlot === s);
                const valSub = entry ? entry.subjectId : "";
                const valTch = entry ? entry.teacherId : "";
                const valRoom = entry ? entry.room : "";

                // Render subject and teacher selection options
                let subSelect = `<select class="cell-sub" data-day="${d}" data-slot="${s}" style="padding:2px; font-size:0.75rem; width:100px; margin-bottom:2px;"><option value="">Subject</option>`;
                subjects.forEach(sub => {
                    subSelect += `<option value="${sub.id}" ${sub.id === valSub ? "selected" : ""}>${sub.name}</option>`;
                });
                subSelect += `</select>`;

                let tchSelect = `<select class="cell-tch" style="padding:2px; font-size:0.75rem; width:100px; margin-bottom:2px;"><option value="">Teacher</option>`;
                teachers.forEach(t => {
                    tchSelect += `<option value="${t.id}" ${t.id === valTch ? "selected" : ""}>${t.name}</option>`;
                });
                tchSelect += `</select>`;

                html += `
                    <td>
                        <div style="display:flex; flex-direction:column; align-items:center;">
                            ${subSelect}
                            ${tchSelect}
                            <input type="text" class="cell-room" value="${escapeHTML(valRoom)}" placeholder="Rm" style="padding:2px 4px; font-size:0.75rem; width:100px; text-align:center;">
                        </div>
                    </td>
                `;
            });
            html += `</tr>`;
        });

        html += `</tbody></table>
            <div style="display:flex; justify-content:flex-end; margin-top:15px;">
                <button type="button" onclick="submitTimetableConfig()" id="saveTimetableBtn">Save Schedule Grid</button>
            </div>
        `;
        editArea.innerHTML = html;
    };

    window.submitTimetableConfig = async function() {
        const secId = selectSection.value;
        if (!secId) return;

        const saveBtn = document.getElementById("saveTimetableBtn");
        try {
            saveBtn.textContent = "Saving Configuration...";
            saveBtn.disabled = true;

            const subSelects = document.querySelectorAll(".cell-sub");
            
            for (const select of subSelects) {
                const day = select.getAttribute("data-day");
                const timeSlot = select.getAttribute("data-slot");
                const rowDiv = select.parentElement;
                
                const subjectId = select.value;
                const teacherId = rowDiv.querySelector(".cell-tch").value;
                const room = rowDiv.querySelector(".cell-room").value.trim();

                const section = sections.find(s => s.id === secId);
                const courseId = section ? section.courseId : "";

                if (subjectId && teacherId) {
                    await saveTimetableEntry({
                        sectionId: secId,
                        courseId,
                        day,
                        timeSlot,
                        subjectId,
                        teacherId,
                        room
                    });
                } else if (!subjectId && !teacherId) {
                    // Clear the slot if empty
                    const q = query(
                        collection(db, "timetable"),
                        where("sectionId", "==", secId),
                        where("day", "==", day),
                        where("timeSlot", "==", timeSlot)
                    );
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                        await deleteTimetableEntry(snap.docs[0].id);
                    }
                }
            }

            alert("Timetable configuration saved successfully!");
            loadTimetableSetup();
        } catch (err) {
            alert("Error saving timetable: " + err.message);
        } finally {
            saveBtn.textContent = "Save Schedule Grid";
            saveBtn.disabled = false;
        }
    };
}

// Auto-boot handlers
if (document.getElementById("studentTimetableContainer")) {
    renderStudentTimetable();
}
if (document.getElementById("teacherTimetableContainer")) {
    renderTeacherTimetable();
}
if (document.getElementById("adminTimetableContainer")) {
    renderAdminTimetablePage();
}
