// ─── attendance.js ──────────────────────────────────────────────────────────
// Attendance module logic: mark, load, and calculate attendance sheets.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where, setDoc } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { sections, loadSections } from "./sections.js";
import { courses, loadCourses } from "./courses.js";
import { students, loadStudents } from "./students.js";

export async function saveStudentAttendance(studentId, sectionId, courseId, dateStr, status) {
    const q = query(
        collection(db, "attendance"),
        where("studentId", "==", studentId),
        where("date", "==", dateStr)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        await updateDoc(doc(db, "attendance", snap.docs[0].id), {
            status,
            lastUpdated: Date.now()
        });
    } else {
        await addDoc(collection(db, "attendance"), {
            studentId,
            sectionId,
            courseId,
            date: dateStr,
            status,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        });
    }
}

export async function getStudentAttendance(studentId) {
    const q = query(
        collection(db, "attendance"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getSectionAttendance(sectionId, dateStr) {
    const q = query(
        collection(db, "attendance"),
        where("sectionId", "==", sectionId),
        where("date", "==", dateStr)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

// Render student attendance page details
export async function renderStudentAttendancePage() {
    const mainSection = document.getElementById("studentAttendanceContainer");
    if (!mainSection) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    await loadSections();
    await loadCourses();
    const studentRecords = await getStudentAttendance(student.id);

    // Calculate percentage
    const total = studentRecords.length;
    const present = studentRecords.filter(r => r.status === "Present" || r.status === "Leave").length;
    const percentage = total > 0 ? ((present / total) * 100).toFixed(1) : "100.0";

    // Overall metrics UI
    const overallPercentEl = document.getElementById("overallAttendancePercent");
    if (overallPercentEl) {
        overallPercentEl.textContent = `${percentage}%`;
        overallPercentEl.style.color = parseFloat(percentage) < 75 ? "var(--danger)" : "var(--success)";
    }

    const warningEl = document.getElementById("attendanceWarningBox");
    if (warningEl) {
        if (parseFloat(percentage) < 75) {
            warningEl.style.display = "block";
            warningEl.innerHTML = `<p style="color:var(--danger); font-weight:700;">⚠️ Attendance Shortage Warning: Your attendance (${percentage}%) is below the required 75% threshold.</p>`;
        } else {
            warningEl.style.display = "none";
        }
    }

    // Daily records rendering
    const listBody = document.getElementById("attendanceRecordsBody");
    if (listBody) {
        if (studentRecords.length === 0) {
            listBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">No attendance records found yet.</td></tr>`;
            return;
        }

        // Sort by date descending
        studentRecords.sort((a, b) => new Date(b.date) - new Date(a.date));

        let html = "";
        studentRecords.forEach(r => {
            const courseName = r.courseId ? (courses.find(c => c.id === r.courseId)?.name || r.courseId) : "General Lecture";
            let statusColor = "var(--success)";
            if (r.status === "Absent") statusColor = "var(--danger)";
            else if (r.status === "Leave") statusColor = "var(--primary)";

            html += `
                <tr>
                    <td>${escapeHTML(r.date)}</td>
                    <td>${escapeHTML(courseName)}</td>
                    <td style="font-weight:600; color:${statusColor};">${escapeHTML(r.status)}</td>
                    <td>${new Date(r.lastUpdated || r.createdAt).toLocaleTimeString()}</td>
                </tr>
            `;
        });
        listBody.innerHTML = html;
    }
}

// Mark attendance as teacher
export async function renderTeacherAttendancePage() {
    const markContainer = document.getElementById("teacherAttendanceMarkContainer");
    if (!markContainer) return;

    await loadSections();
    await loadCourses();
    await loadStudents();

    const selectSection = document.getElementById("attendanceSectionSelect");
    const dateInput = document.getElementById("attendanceDateInput");
    
    // Set default date to today
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split("T")[0];
    }

    // Populate sections dropdown
    if (selectSection && selectSection.options.length <= 1) {
        sections.forEach(sec => {
            const crs = courses.find(c => c.id === sec.courseId);
            const opt = document.createElement("option");
            opt.value = sec.id;
            opt.textContent = `${crs ? crs.name : "Unknown"} • Sem ${sec.semester} • Sec ${sec.section}`;
            selectSection.appendChild(opt);
        });
    }

    window.loadAttendanceRoster = async function() {
        const secId = selectSection.value;
        const dateStr = dateInput.value;
        const rosterBody = document.getElementById("attendanceRosterBody");

        if (!secId || !dateStr) {
            alert("Please select a section and a date.");
            return;
        }

        rosterBody.innerHTML = `<tr><td colspan="4" style="text-align:center;">Loading roster...</td></tr>`;

        const secStudents = students.filter(s => s.sectionId === secId);
        const section = sections.find(s => s.id === secId);
        const courseId = section ? section.courseId : "";

        if (secStudents.length === 0) {
            rosterBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">No registered students in this section.</td></tr>`;
            return;
        }

        // Fetch marked attendance for today
        const markedList = await getSectionAttendance(secId, dateStr);

        let html = "";
        secStudents.forEach(stu => {
            const markedVal = markedList.find(m => m.studentId === stu.id)?.status || "Present";
            
            html += `
                <tr data-student-id="${escapeHTML(stu.id)}">
                    <td>${escapeHTML(stu.id)}</td>
                    <td>${escapeHTML(stu.name)}</td>
                    <td>
                        <select class="statusSelect">
                            <option value="Present" ${markedVal === "Present" ? "selected" : ""}>Present</option>
                            <option value="Absent" ${markedVal === "Absent" ? "selected" : ""}>Absent</option>
                            <option value="Leave" ${markedVal === "Leave" ? "selected" : ""}>Leave</option>
                        </select>
                    </td>
                    <td>
                        <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="quickMarkStatus('${escapeHTML(stu.id)}', 'Present')">P</button>
                        <button type="button" class="btn danger" style="min-height:30px; padding:4px 8px; font-size:0.8rem; background:var(--danger);" onclick="quickMarkStatus('${escapeHTML(stu.id)}', 'Absent')">A</button>
                    </td>
                </tr>
            `;
        });
        rosterBody.innerHTML = html;
    };

    window.quickMarkStatus = function(stuId, status) {
        const rows = document.querySelectorAll("#attendanceRosterBody tr");
        rows.forEach(r => {
            if (r.getAttribute("data-student-id") === stuId) {
                const select = r.querySelector(".statusSelect");
                if (select) select.value = status;
            }
        });
    };

    window.bulkMarkAttendance = function(status) {
        const selects = document.querySelectorAll(".statusSelect");
        selects.forEach(s => {
            s.value = status;
        });
    };

    window.submitAttendanceSheet = async function() {
        const secId = selectSection.value;
        const dateStr = dateInput.value;
        const rows = document.querySelectorAll("#attendanceRosterBody tr");
        const section = sections.find(s => s.id === secId);
        const courseId = section ? section.courseId : "";

        if (rows.length === 0 || !secId) {
            alert("No roster loaded.");
            return;
        }

        try {
            const submitBtn = document.getElementById("submitAttendanceBtn");
            if (submitBtn) {
                submitBtn.textContent = "Saving...";
                submitBtn.disabled = true;
            }

            for (const r of rows) {
                const stuId = r.getAttribute("data-student-id");
                const status = r.querySelector(".statusSelect").value;
                if (stuId) {
                    await saveStudentAttendance(stuId, secId, courseId, dateStr, status);
                }
            }

            alert("Attendance saved successfully!");
            loadAttendanceRoster();
        } catch (err) {
            alert("Error saving attendance: " + err.message);
        } finally {
            const submitBtn = document.getElementById("submitAttendanceBtn");
            if (submitBtn) {
                submitBtn.textContent = "Submit Roster";
                submitBtn.disabled = false;
            }
        }
    };
}

// Expose handlers globally
window.saveStudentAttendance = saveStudentAttendance;
window.getStudentAttendance  = getStudentAttendance;
window.getSectionAttendance  = getSectionAttendance;

// Auto-run if elements exist
if (document.getElementById("studentAttendanceContainer")) {
    renderStudentAttendancePage();
}
if (document.getElementById("teacherAttendanceMarkContainer")) {
    renderTeacherAttendancePage();
}
