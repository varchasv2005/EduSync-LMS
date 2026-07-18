// ─── teacherAssignments.js ──────────────────────────────────────────────────
// Handles teacher assignment uploads on teacher-assignments.html.
//
// Upload flow:
//   Teacher fills form → file sent to Cloudinary (unsigned, no backend) →
//   Cloudinary response (secure_url, public_id, etc.) → saved to Firestore
//   studentAssignments collection → students read Firestore → download via secure_url
//
// courseId / sectionId / subjectId are read automatically from
// currentTeachingAssignment (set when teacher selects a teaching context).
// The teacher is never asked to select them manually.

import {
    auth,
    db,
    collection,
    doc,
    addDoc,
    getDocs,
    deleteDoc,
    query,
    where,
    onAuthStateChanged
} from "./firebase.js";

import { uploadAssignment } from "./cloudinary.js";
import { courses, loadCourses } from "./courses.js";
import { sections, loadSections } from "./sections.js";
import { subjects, loadSubjects } from "./subjects.js";
import { escapeHTML } from "./utils.js";

// ─── Active Class Info Card ───────────────────────────────────────────────────
// Reads currentTeachingAssignment from localStorage and resolves the human-
// readable course / section / subject names, then renders them in the card.

async function loadActiveClassInfo() {
    const infoEl = document.getElementById("activeClassDetails");
    if (!infoEl) return;

    const currentAssignment = JSON.parse(
        localStorage.getItem("currentTeachingAssignment")
    );

    if (!currentAssignment) {
        infoEl.textContent = "No active class selected.";
        return;
    }

    try {
        await Promise.all([loadCourses(), loadSections(), loadSubjects()]);

        const subject  = subjects.find(s => s.id === currentAssignment.subjectId);
        const section  = sections.find(s => s.id === currentAssignment.sectionId);
        const course   = section ? courses.find(c => c.id === section.courseId) : null;

        const subjectName  = subject ? subject.name : "Unknown Subject";
        const sectionLabel = section
            ? `Semester ${section.semester} • Section ${section.section}`
            : "Unknown Section";
        const courseName   = course ? course.name : "Unknown Course";

        infoEl.textContent = `${courseName} — ${subjectName} (${sectionLabel})`;
    } catch (err) {
        console.error("Error loading active class details:", err);
        infoEl.textContent = "Error loading class details.";
    }
}

// ─── Load Uploaded Assignments Table (Teacher View) ───────────────────────────
// Queries studentAssignments filtered by the teacher's active class context,
// then renders rows into #teacherAssignmentsTableBody.
// Reads the Cloudinary response fields stored in Firestore.

export async function loadTeacherAssignmentsList() {
    const tbody = document.getElementById("teacherAssignmentsTableBody");
    if (!tbody) return;

    const currentAssignment = JSON.parse(
        localStorage.getItem("currentTeachingAssignment")
    );
    const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));

    if (!currentAssignment || !teacher) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--danger);">
            Error: No active class selected or teacher session not found.
        </td></tr>`;
        return;
    }

    if (!currentAssignment.sectionId || !currentAssignment.subjectId || !teacher.id) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--danger);">
            Error: Invalid class configuration or teacher session details.
        </td></tr>`;
        return;
    }

    try {
        const q = query(
            collection(db, "studentAssignments"),
            where("sectionId",  "==", currentAssignment.sectionId),
            where("subjectId",  "==", currentAssignment.subjectId),
            where("teacherId",  "==", teacher.id)
        );

        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:15px;">
                No assignments uploaded for this class yet.
            </td></tr>`;
            return;
        }

        // Sort newest first
        const docs = snapshot.docs
            .map(d => ({ firestoreId: d.id, ...d.data() }))
            .sort((a, b) => b.createdAt - a.createdAt);

        let html = "";
        docs.forEach(data => {
            // Format file size as KB / MB
            const sizeLabel = data.bytes
                ? data.bytes >= 1_048_576
                    ? `${(data.bytes / 1_048_576).toFixed(1)} MB`
                    : `${(data.bytes / 1024).toFixed(0)} KB`
                : "—";

            html += `
            <tr>
                <td><strong>${escapeHTML(data.title)}</strong></td>
                <td>${escapeHTML(data.description)}</td>
                <td>
                    <a href="${escapeHTML(data.secure_url)}"
                       target="_blank"
                       style="color:var(--primary);text-decoration:underline;font-weight:500;">
                        ${escapeHTML(data.original_filename || "View File")}
                        <span style="font-size:0.75rem;opacity:0.7;">(${escapeHTML((data.format || "").toUpperCase())} · ${sizeLabel})</span>
                    </a>
                </td>
                <td>${escapeHTML(data.dueDate)}</td>
                <td>
                    <button type="button"
                            style="background:var(--danger);border-color:var(--danger);color:white;"
                            onclick="deleteStudentAssignment('${data.firestoreId}')">
                        Delete
                    </button>
                </td>
            </tr>`;
        });

        tbody.innerHTML = html;
    } catch (err) {
        console.error("Error loading teacher assignments:", err);
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--danger);">
            Failed to load assignments: ${escapeHTML(err.message)}
        </td></tr>`;
    }
}

// ─── Delete Assignment ────────────────────────────────────────────────────────
// Deletes only the Firestore record. Cloudinary files cannot be deleted from
// the browser (no Admin API / no API secret — by design per project rules).

export async function deleteStudentAssignment(firestoreId) {
    const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));
    if (!teacher) {
        alert("You must be logged in as a teacher to delete assignments.");
        return;
    }

    if (!confirm("Are you sure you want to delete this assignment? This cannot be undone.")) {
        return;
    }

    try {
        // Fetch the record first to verify teacher ownership
        const snap = await getDocs(
            query(collection(db, "studentAssignments"))
        );
        const match = snap.docs.find(d => d.id === firestoreId);

        if (!match) {
            alert("Assignment record not found.");
            return;
        }

        const data = match.data();

        if (data.teacherId !== teacher.id) {
            alert("Permission denied. You can only delete assignments that you uploaded.");
            return;
        }

        await deleteDoc(doc(db, "studentAssignments", firestoreId));

        alert("Assignment deleted successfully.");
        await loadTeacherAssignmentsList();
    } catch (err) {
        console.error("Delete failed:", err);
        alert(`Delete failed: ${err.message}`);
    }
}

// Expose for inline onclick="" handlers in HTML
window.deleteStudentAssignment = deleteStudentAssignment;

// ─── Upload Form Handler ──────────────────────────────────────────────────────
// Attaches to #assignmentUploadForm on teacher-assignments.html.
// Sets window.__cloudinaryFormOwner = true so that the old studentAssignments.js
// listener knows not to also attach to the same form.

const uploadForm = document.getElementById("assignmentUploadForm");

if (uploadForm) {

    // Claim ownership so studentAssignments.js skips its own listener
    window.__cloudinaryFormOwner = true;

    uploadForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const currentAssignment = JSON.parse(
            localStorage.getItem("currentTeachingAssignment")
        );
        const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));

        if (!currentAssignment || !teacher) {
            alert("Active class information or teacher session not found.");
            return;
        }

        // ── DOM references ────────────────────────────────────────────────────
        const titleInput     = document.getElementById("assignmentTitle");
        const descInput      = document.getElementById("assignmentDesc");
        const dueDateInput   = document.getElementById("assignmentDueDate");
        const fileInput      = document.getElementById("assignmentFile");
        const uploadBtn      = document.getElementById("uploadBtn");

        const progressContainer = document.getElementById("uploadProgressContainer");
        const progressBar       = document.getElementById("uploadProgressBar");
        const progressText      = document.getElementById("uploadProgressText");
        const statusMsg         = document.getElementById("uploadStatusMessage");

        const title       = titleInput.value.trim();
        const description = descInput.value.trim();
        const dueDate     = dueDateInput.value;
        const file        = fileInput.files[0];

        if (!title || !description || !dueDate || !file) {
            alert("All fields are required.");
            return;
        }

        // ── Show progress UI ──────────────────────────────────────────────────
        progressContainer.style.display = "block";
        progressBar.style.width         = "0%";
        progressText.textContent        = "0%";
        statusMsg.style.display         = "none";
        uploadBtn.disabled              = true;
        uploadBtn.textContent           = "Uploading…";

        // Animate indeterminate progress while fetch is in-flight
        // (Cloudinary's unsigned upload via fetch has no progress events)
        let fakePct = 0;
        const fakeTimer = setInterval(() => {
            if (fakePct < 85) {
                fakePct += Math.random() * 6;
                progressBar.style.width  = `${Math.min(fakePct, 85)}%`;
                progressText.textContent = `${Math.round(Math.min(fakePct, 85))}%`;
            }
        }, 300);

        try {
            // ── Upload to Cloudinary ──────────────────────────────────────────
            // cloudinary.js validates file type / size and throws on failure
            const cloudinaryData = await uploadAssignment(file);
            console.log("Cloudinary Upload Response:", cloudinaryData);

            // Snap progress to 100 %
            clearInterval(fakeTimer);
            progressBar.style.width  = "100%";
            progressText.textContent = "100%";

            // ── Resolve courseId from section data ────────────────────────────
            await loadSections();
            const section  = sections.find(s => s.id === currentAssignment.sectionId);
            const courseId = section ? section.courseId : "";

            // ── Save to Firestore ─────────────────────────────────────────────
            await addDoc(collection(db, "studentAssignments"), {
                title,
                description,
                courseId,
                sectionId:         currentAssignment.sectionId,
                subjectId:         currentAssignment.subjectId,
                teacherId:         teacher.id,
                teacherName:       teacher.name,
                dueDate,

                // Cloudinary response fields
                secure_url:        cloudinaryData.secure_url || "",
                public_id:         cloudinaryData.public_id || "",
                original_filename: cloudinaryData.original_filename || "",
                bytes:             cloudinaryData.bytes || 0,
                format:            cloudinaryData.format || "",
                resource_type:     cloudinaryData.resource_type || "",

                createdAt:         Date.now()
            });

            // ── Success state ─────────────────────────────────────────────────
            statusMsg.style.color   = "var(--success)";
            statusMsg.textContent   = "✓ Assignment uploaded successfully!";
            statusMsg.style.display = "block";

            // Reset form
            titleInput.value   = "";
            descInput.value    = "";
            dueDateInput.value = "";
            fileInput.value    = "";

            // Refresh the assignments table
            await loadTeacherAssignmentsList();

        } catch (err) {
            clearInterval(fakeTimer);
            console.error("Upload error:", err);

            statusMsg.style.color   = "var(--danger)";
            statusMsg.textContent   = `Upload failed: ${err.message}`;
            statusMsg.style.display = "block";

            alert(`Upload failed: ${err.message}`);
        } finally {
            progressContainer.style.display = "none";
            uploadBtn.disabled              = false;
            uploadBtn.textContent           = "Upload Assignment";
        }
    });
}

// ─── Bootstrap on teacher-assignments.html ─────────────────────────────────
onAuthStateChanged(auth, (user) => {
    if (user && document.getElementById("activeClassDetails")) {
        loadActiveClassInfo().then(loadTeacherAssignmentsList);
    }
});
