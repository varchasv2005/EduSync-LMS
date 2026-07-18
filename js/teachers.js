// ─── teachers.js ───────────────────────────────────────────────────────────
// The shared teacher roster (state used by assignments) plus
// the Registered Teachers management page (teacher-management.html): search/filter
// table and the view/edit/delete modal.

import { db, collection, getDocs, doc, updateDoc, deleteDoc } from "./firebase.js";
import { escapeHTML } from "./utils.js";

// ─── Shared state ─────────────────────────────────────────────────────────────
export const teachers = [];
export let teachersLoaded = false;

// ─── Load all teachers from Database ────────────────────────────────────────
export async function loadTeachers(forceRefresh = false) {
    if (teachersLoaded && !forceRefresh) {
        return teachers;
    }

    const snapshot = await getDocs(collection(db, "teachers"));
    teachers.length = 0;

    snapshot.docs.forEach(doc => {
        teachers.push({
            firestoreId: doc.id,
            ...doc.data()
        });
    });

    teachersLoaded = true;

    if (document.getElementById("teacherTableBody")) {
        displayTeachers();
    }

    return teachers;
}

// ─── Teacher list: display with search (teacher-management.html) ───────────
export function displayTeachers() {
    const tableBody = document.getElementById("teacherTableBody");
    if (!tableBody) return;

    const searchText = document.getElementById("searchBox")?.value.toLowerCase().trim() || "";

    let html = "";
    teachers.forEach(teacher => {
        const searchableText = `
            ${teacher.id}
            ${teacher.name}
            ${teacher.username}
            ${teacher.email}
        `.toLowerCase();

        const matchesSearch = searchableText.includes(searchText);
        if (!matchesSearch) return;

        html += `
        <tr>
            <td>${escapeHTML(teacher.id)}</td>
            <td>${escapeHTML(teacher.name)}</td>
            <td>${escapeHTML(teacher.username)}</td>
            <td>${escapeHTML(teacher.email)}</td>
            <td>
                <button onclick="viewTeacher('${escapeHTML(teacher.id)}')">View Details</button>
            </td>
        </tr>
        `;
    });
    tableBody.innerHTML = html;
}

// ─── View teacher modal ───────────────────────────────────────────────────────
export function viewTeacher(id) {
    const teacher = teachers.find(t => t.id === id);
    if (!teacher) return;

    document.getElementById("teacherDetails").innerHTML = `
        <h2>${escapeHTML(teacher.name)}</h2>
        <p><strong>ID:</strong> ${escapeHTML(teacher.id)}</p>
        <p><strong>Username:</strong> ${escapeHTML(teacher.username)}</p>
        <p><strong>Email:</strong> ${escapeHTML(teacher.email)}</p>
        <br>
        <button onclick="enableTeacherEditing('${escapeHTML(teacher.id)}')">Edit</button>
        <button onclick="deleteTeacher('${escapeHTML(teacher.id)}')">Delete</button>
    `;

    document.getElementById("teacherModal").style.display = "block";
}

// ─── Close modal ──────────────────────────────────────────────────────────────
export function closeTeacherModal() {
    const modal = document.getElementById("teacherModal");
    if (modal) modal.style.display = "none";
}

// ─── Enable editing in modal ──────────────────────────────────────────────────
export function enableTeacherEditing(id) {
    const teacher = teachers.find(t => t.id === id);
    if (!teacher) return;

    document.getElementById("teacherDetails").innerHTML = `
    <h2>Edit Teacher</h2>
    <p><strong>ID:</strong> ${escapeHTML(teacher.id)}</p>
    <p><strong>Name:</strong> ${escapeHTML(teacher.name)}</p>
    <hr><br>
    <label>Username</label>
    <input type="text" id="editTeacherUsername" value="${escapeHTML(teacher.username)}">
    <br><br>
    <label>Email</label>
    <input type="email" id="editTeacherEmail" value="${escapeHTML(teacher.email)}">
    <br><br>
    <button onclick="saveTeacher('${escapeHTML(teacher.id)}')">Save</button>
    <button onclick="deleteTeacher('${escapeHTML(teacher.id)}')">Delete</button>
    `;
    document.getElementById("teacherModal").style.display = "block";
}

// ─── Save teacher edits ───────────────────────────────────────────────────────
export async function saveTeacher(id) {
    const teacher = teachers.find(t => t.id === id);
    if (!teacher) return;

    const username = document.getElementById("editTeacherUsername").value.trim();
    const email = document.getElementById("editTeacherEmail").value.trim();

    if (!username || !email) {
        alert("Please fill all fields.");
        return;
    }

    teacher.username = username;
    teacher.email = email;

    if (teacher.firestoreId) {
        await updateDoc(doc(db, "teachers", teacher.firestoreId), {
            username,
            email,
            lastUpdated: Date.now()
        });
    }

    await loadTeachers(true);
    closeTeacherModal();
    alert("Teacher updated successfully.");
}

// ─── Delete teacher ───────────────────────────────────────────────────────────
export async function deleteTeacher(id) {
    if (!confirm("Delete this teacher?")) return;

    const teacher = teachers.find(t => t.id === id);
    if (teacher && teacher.firestoreId) {
        await deleteDoc(doc(db, "teachers", teacher.firestoreId));
    }

    await loadTeachers(true);
    closeTeacherModal();
}

// ─── Expose functions used by inline onclick="" attributes in HTML ─────────────
window.displayTeachers = displayTeachers;
window.viewTeacher     = viewTeacher;
window.closeTeacherModal = closeTeacherModal;
window.enableTeacherEditing = enableTeacherEditing;
window.saveTeacher     = saveTeacher;
window.deleteTeacher   = deleteTeacher;

if (document.getElementById("teacherTableBody")) {
    loadTeachers();
}
