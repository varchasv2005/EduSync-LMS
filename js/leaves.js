// ─── leaves.js ──────────────────────────────────────────────────────────────
// Leave management module: workflow logs for leave applications, teacher recommendations, and admin approvals.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where, getDoc } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { students, loadStudents } from "./students.js";

export async function submitLeaveRequest(leaveRecord) {
    await addDoc(collection(db, "leaves"), {
        ...leaveRecord,
        status: "Pending",
        teacherRemarks: "",
        adminRemarks: "",
        createdAt: Date.now(),
        lastUpdated: Date.now()
    });
}

export async function getStudentLeaves(studentId) {
    const q = query(
        collection(db, "leaves"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function updateLeaveStatus(leaveId, fieldUpdates) {
    await updateDoc(doc(db, "leaves", leaveId), {
        ...fieldUpdates,
        lastUpdated: Date.now()
    });
}

// Render student leave requests dashboard page
export async function renderStudentLeavesPage() {
    const leavesPanel = document.getElementById("studentLeavesPanel");
    if (!leavesPanel) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    const leaveList = await getStudentLeaves(student.id);

    // Render list
    const listBody = document.getElementById("studentLeavesTableBody");
    if (listBody) {
        if (leaveList.length === 0) {
            listBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No leave applications found.</td></tr>`;
        } else {
            // Sort by createdAt desc
            leaveList.sort((a, b) => b.createdAt - a.createdAt);

            let html = "";
            leaveList.forEach(l => {
                let badgeColor = "var(--text-muted)";
                if (l.status === "Approved") badgeColor = "var(--success)";
                else if (l.status === "Rejected") badgeColor = "var(--danger)";
                else if (l.status === "Recommended") badgeColor = "var(--primary)";

                html += `
                    <tr>
                        <td>${escapeHTML(l.leaveType)}</td>
                        <td>${escapeHTML(l.startDate)} to ${escapeHTML(l.endDate)}</td>
                        <td>${escapeHTML(l.reason)}</td>
                        <td style="font-weight:600; color:${badgeColor};">${escapeHTML(l.status)}</td>
                        <td>Tch: ${escapeHTML(l.teacherRemarks || "-")}<br>Adm: ${escapeHTML(l.adminRemarks || "-")}</td>
                        <td>${new Date(l.createdAt).toLocaleDateString()}</td>
                    </tr>
                `;
            });
            listBody.innerHTML = html;
        }
    }

    // Submit leave form listener
    window.applyStudentLeave = async function(e) {
        e.preventDefault();
        const leaveType = document.getElementById("leaveTypeSelect").value;
        const startDate = document.getElementById("leaveStartDate").value;
        const endDate = document.getElementById("leaveEndDate").value;
        const reason = document.getElementById("leaveReasonText").value.trim();

        if (!leaveType || !startDate || !endDate || !reason) {
            alert("Please fill all application fields.");
            return;
        }

        try {
            const submitBtn = document.getElementById("submitLeaveBtn");
            submitBtn.textContent = "Submitting Application...";
            submitBtn.disabled = true;

            await submitLeaveRequest({
                studentId: student.id,
                studentName: student.name,
                sectionId: student.sectionId,
                leaveType,
                startDate,
                endDate,
                reason
            });

            alert("Leave application submitted successfully!");
            document.getElementById("leaveApplicationForm").reset();
            renderStudentLeavesPage();
        } catch (err) {
            alert("Error applying for leave: " + err.message);
        } finally {
            const submitBtn = document.getElementById("submitLeaveBtn");
            submitBtn.textContent = "Apply for Leave";
            submitBtn.disabled = false;
        }
    };

    const form = document.getElementById("leaveApplicationForm");
    if (form) {
        form.removeEventListener("submit", window.applyStudentLeave);
        form.addEventListener("submit", window.applyStudentLeave);
    }
}

// Render teacher leaf recommendation roster
export async function renderTeacherLeavesPage() {
    const listBody = document.getElementById("teacherLeavesRosterBody");
    if (!listBody) return;

    const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));
    if (!teacher) return;

    // Load leaves matching this teacher's active classes
    const currentAssignment = JSON.parse(localStorage.getItem("currentTeachingAssignment"));
    const sectionId = currentAssignment ? currentAssignment.sectionId : "";

    const snap = await getDocs(collection(db, "leaves"));
    const leavesList = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));

    if (!sectionId) {
        listBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--danger); font-weight:600;">⚠️ Please select an active teaching assignment/class context from the dashboard first.</td></tr>`;
        return;
    }

    const relevantLeaves = leavesList.filter(l => l.sectionId === sectionId && l.status === "Pending");

    if (relevantLeaves.length === 0) {
        listBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No pending student leaves in your active class.</td></tr>`;
        return;
    }

    let html = "";
    relevantLeaves.forEach(l => {
        html += `
            <tr data-leave-id="${escapeHTML(l.firestoreId)}">
                <td>${escapeHTML(l.studentName)} (${escapeHTML(l.studentId)})</td>
                <td>${escapeHTML(l.leaveType)}</td>
                <td>${escapeHTML(l.startDate)} to ${escapeHTML(l.endDate)}</td>
                <td>${escapeHTML(l.reason)}</td>
                <td>
                    <input type="text" class="tRemarks" placeholder="Teacher Remarks" style="padding:4px; width:120px; font-size:0.85rem;">
                </td>
                <td>
                    <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="teacherRecommend('${escapeHTML(l.firestoreId)}', 'Recommended')">Recommend</button>
                    <button type="button" class="btn danger" style="min-height:30px; padding:4px 8px; font-size:0.8rem; background:var(--danger);" onclick="teacherRecommend('${escapeHTML(l.firestoreId)}', 'Rejected')">Reject</button>
                </td>
            </tr>
        `;
    });
    listBody.innerHTML = html;

    window.teacherRecommend = async function(id, recommendation) {
        const row = document.querySelector(`tr[data-leave-id="${id}"]`);
        const remarks = row.querySelector(".tRemarks").value.trim();

        try {
            await updateLeaveStatus(id, {
                status: recommendation,
                teacherRemarks: remarks
            });
            alert("Leave application updated.");
            renderTeacherLeavesPage();
        } catch (err) {
            alert("Error updating leave: " + err.message);
        }
    };
}

// Render admin leave approvals
export async function renderAdminLeavesPage() {
    const listBody = document.getElementById("adminLeavesRosterBody");
    if (!listBody) return;

    const snap = await getDocs(collection(db, "leaves"));
    const leavesList = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));

    // Admin reviews Recommended or pending leaves
    const pendingLeaves = leavesList.filter(l => l.status === "Recommended" || l.status === "Pending");

    if (pendingLeaves.length === 0) {
        listBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No pending leave approvals found.</td></tr>`;
        return;
    }

    let html = "";
    pendingLeaves.forEach(l => {
        html += `
            <tr data-leave-id="${escapeHTML(l.firestoreId)}">
                <td>${escapeHTML(l.studentName)} (${escapeHTML(l.studentId)})</td>
                <td>${escapeHTML(l.leaveType)} (Status: ${escapeHTML(l.status)})</td>
                <td>${escapeHTML(l.startDate)} to ${escapeHTML(l.endDate)}</td>
                <td>Reason: ${escapeHTML(l.reason)}<br>Tch Remarks: ${escapeHTML(l.teacherRemarks || "-")}</td>
                <td>
                    <input type="text" class="aRemarks" placeholder="Admin Remarks" style="padding:4px; width:120px; font-size:0.85rem;">
                </td>
                <td>
                    <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="adminApprove('${escapeHTML(l.firestoreId)}', 'Approved')">Approve</button>
                    <button type="button" class="btn danger" style="min-height:30px; padding:4px 8px; font-size:0.8rem; background:var(--danger);" onclick="adminApprove('${escapeHTML(l.firestoreId)}', 'Rejected')">Reject</button>
                </td>
            </tr>
        `;
    });
    listBody.innerHTML = html;

    window.adminApprove = async function(id, approval) {
        const row = document.querySelector(`tr[data-leave-id="${id}"]`);
        const remarks = row.querySelector(".aRemarks").value.trim();

        try {
            await updateLeaveStatus(id, {
                status: approval,
                adminRemarks: remarks
            });
            alert("Leave application has been " + approval + ".");
            renderAdminLeavesPage();
        } catch (err) {
            alert("Error updating leave approval: " + err.message);
        }
    };
}

// Auto-run dashboard hooks
if (document.getElementById("studentLeavesPanel")) {
    renderStudentLeavesPage();
}
if (document.getElementById("teacherLeavesRosterBody")) {
    renderTeacherLeavesPage();
}
if (document.getElementById("adminLeavesRosterBody")) {
    renderAdminLeavesPage();
}
