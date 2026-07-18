// ─── studentAssignments.js ───────────────────────────────────────────────────
// Core business logic for student assignment uploads (teacher dashboard),
// and viewing/downloading assignments (student dashboard).
//
// Matches existing patterns of using async/await and ES modules.

import {
    auth,
    db,
    storage,
    collection,
    doc,
    addDoc,
    getDocs,
    deleteDoc,
    updateDoc,
    query,
    where,
    limit,
    ref,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject,
    onAuthStateChanged
} from "./firebase.js";

import { courses, loadCourses } from "./courses.js";
import { sections, loadSections } from "./sections.js";
import { subjects, loadSubjects } from "./subjects.js";
import { escapeHTML } from "./utils.js";

// ─── Active Class Info for Teachers ───────────────────────────────────────────

async function loadActiveClassInfo() {
    const infoContainer = document.getElementById("activeClassDetails");
    if (!infoContainer) return;

    const currentAssignment = JSON.parse(localStorage.getItem("currentTeachingAssignment"));
    if (!currentAssignment) {
        infoContainer.textContent = "No active class selected.";
        return;
    }

    try {
        await Promise.all([loadCourses(), loadSections(), loadSubjects()]);
        
        const subject = subjects.find(s => s.id === currentAssignment.subjectId);
        const section = sections.find(s => s.id === currentAssignment.sectionId);
        const course = section ? courses.find(c => c.id === section.courseId) : null;

        const subjectName = subject ? subject.name : "Unknown Subject";
        const sectionName = section ? `Semester ${section.semester} • Section ${section.section}` : "Unknown Section";
        const courseName = course ? course.name : "Unknown Course";

        infoContainer.textContent = `${courseName} — ${subjectName} (${sectionName})`;
    } catch (error) {
        console.error("Error loading active class details:", error);
        infoContainer.textContent = "Error loading active class details.";
    }
}

// ─── Load Uploaded Assignments for Teacher ────────────────────────────────────

export async function loadTeacherAssignmentsList() {
    const tbody = document.getElementById("teacherAssignmentsTableBody");
    if (!tbody) return;

    const currentAssignment = JSON.parse(localStorage.getItem("currentTeachingAssignment"));
    const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));

    if (!currentAssignment || !teacher) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--danger);">Error: No class selected or not logged in.</td></tr>`;
        return;
    }

    if (!currentAssignment.sectionId || !currentAssignment.subjectId || !teacher.id) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--danger);">Error: Invalid class configuration or teacher session details.</td></tr>`;
        return;
    }

    try {
        const q = query(
            collection(db, "studentAssignments"),
            where("sectionId", "==", currentAssignment.sectionId),
            where("subjectId", "==", currentAssignment.subjectId),
            where("teacherId", "==", teacher.id)
        );

        const snapshot = await getDocs(q);
        let html = "";

        if (snapshot.empty) {
            html = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 15px;">No assignments uploaded for this class yet.</td></tr>`;
        } else {
            // Sort by createdAt descending
            const sortedDocs = snapshot.docs.map(docSnapshot => ({
                firestoreId: docSnapshot.id,
                ...docSnapshot.data()
            })).sort((a, b) => b.createdAt - a.createdAt);

            sortedDocs.forEach(data => {
                const uploadDate = new Date(data.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                });

                html += `
                <tr>
                    <td><strong>${escapeHTML(data.title)}</strong></td>
                    <td>${escapeHTML(data.description)}</td>
                    <td><a href="${escapeHTML(data.secure_url || data.fileURL)}" target="_blank" style="color: var(--primary); text-decoration: underline; font-weight: 500;">${escapeHTML(data.original_filename || data.fileName || 'View File')}</a></td>
                    <td>${escapeHTML(data.dueDate)}</td>
                    <td>
                        <button type="button" style="background: var(--danger); border-color: var(--danger); color: white;" onclick="deleteStudentAssignment('${data.firestoreId}')">Delete</button>
                    </td>
                </tr>
                `;
            });
        }
        tbody.innerHTML = html;
    } catch (error) {
        console.error("Error loading assignments:", error);
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--danger);">Failed to load assignments: ${escapeHTML(error.message)}</td></tr>`;
    }
}

// ─── Load Assignments for Student (filtered by student's section) ─────────────

export async function loadStudentAssignmentsList() {
    const tbody = document.getElementById("studentAssignmentsTableBody");
    if (!tbody) return;

    // Register event listener for blob download with custom filename (runs once per page load)
    if (!tbody.__downloadHandlerBound) {
        tbody.__downloadHandlerBound = true;
        tbody.addEventListener("click", async (e) => {
            const btn = e.target.closest(".assignment-download-btn");
            if (!btn) return;

            e.preventDefault();
            const url = btn.getAttribute("data-url");
            const title = btn.getAttribute("data-title");
            const format = btn.getAttribute("data-format");

            const originalText = btn.textContent;
            btn.textContent = "Downloading...";
            btn.style.pointerEvents = "none";
            btn.style.opacity = "0.7";

            const safeTitle = title.replace(/[\/\\?%*:|"<>,.]/g, "").trim() || "assignment";
            const extension = format ? `.${format}` : "";
            const filename = `${safeTitle}${extension}`;

            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error("HTTP error " + response.status);
                const blob = await response.blob();
                const blobUrl = URL.createObjectURL(blob);

                const a = document.createElement("a");
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(blobUrl);
            } catch (err) {
                console.error("Fetch download failed, falling back to direct link:", err);
                window.open(btn.href, "_blank");
            } finally {
                btn.textContent = originalText;
                btn.style.pointerEvents = "auto";
                btn.style.opacity = "1";
            }
        });
    }

    const loggedInUid = localStorage.getItem("loggedInUid");
    if (!loggedInUid) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger);">Error: Not logged in.</td></tr>`;
        return;
    }

    try {
        // Fetch fresh student document from Firestore to avoid stale localStorage data
        const studentQuery = query(
            collection(db, "students"),
            where("uid", "==", loggedInUid),
            limit(1)
        );
        const studentSnapshot = await getDocs(studentQuery);
        if (studentSnapshot.empty) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger);">Error: Student profile not found.</td></tr>`;
            return;
        }

        const student = {
            firestoreId: studentSnapshot.docs[0].id,
            ...studentSnapshot.docs[0].data()
        };
        // Update localStorage with fresh data
        localStorage.setItem("loggedInStudent", JSON.stringify(student));

        if (!student.sectionId) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--warning);">You are not assigned to any section. Please contact your administrator.</td></tr>`;
            return;
        }

        await Promise.all([loadCourses(), loadSections(), loadSubjects()]);

        const q = query(
            collection(db, "studentAssignments"),
            where("sectionId", "==", student.sectionId)
        );

        const snapshot = await getDocs(q);
        let html = "";

        if (snapshot.empty) {
            html = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 15px;">No assignments assigned to your section yet.</td></tr>`;
        } else {
            // Sort by createdAt descending
            const sortedDocs = snapshot.docs.map(docSnapshot => ({
                firestoreId: docSnapshot.id,
                ...docSnapshot.data()
            })).sort((a, b) => b.createdAt - a.createdAt);

            sortedDocs.forEach(data => {
                const subject = subjects.find(s => s.id === data.subjectId);
                const subjectName = subject ? subject.name : "Unknown Subject";

                const uploadDate = new Date(data.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric"
                });

                // Support both Cloudinary fields (secure_url/format) and legacy Firebase Storage fields (fileURL/fileType)
                const fileUrl  = data.secure_url  || data.fileURL  || "";
                const fileFormat = data.format || data.fileType || "";
                const hasFile  = !!fileUrl;
                console.log("Student assignments load, title:", data.title, "fileUrl:", fileUrl, "raw data:", data);

                // Force browser download for Cloudinary URLs by appending fl_attachment with the assignment title (only for non-raw assets)
                let downloadUrl = fileUrl;
                if (fileUrl.includes("cloudinary.com") && !fileUrl.includes("/raw/upload/")) {
                    const safeTitle = data.title.replace(/[\/\\?%*:|"<>,.]/g, "").trim() || "assignment";
                    downloadUrl = fileUrl.replace("/upload/", `/upload/fl_attachment:${encodeURIComponent(safeTitle)}/`);
                }

                html += `
                <tr>
                    <td><strong>${escapeHTML(data.title)}</strong></td>
                    <td>${escapeHTML(subjectName)}</td>
                    <td>${escapeHTML(data.teacherName)}</td>
                    <td>${escapeHTML(data.description)}</td>
                    <td>${escapeHTML(uploadDate)}</td>
                    <td>${escapeHTML(data.dueDate)}</td>
                    <td><span style="background: var(--surface-soft); padding: 4px 8px; border-radius: var(--radius-sm); font-size: 0.8rem; font-weight: 600; border: 1px solid var(--border);">${escapeHTML(fileFormat.toUpperCase())}</span></td>
                    <td>
                        ${hasFile 
                            ? `<a href="${escapeHTML(downloadUrl)}" data-url="${escapeHTML(fileUrl)}" data-title="${escapeHTML(data.title)}" data-format="${escapeHTML(fileFormat)}" target="_blank" class="download-link-btn assignment-download-btn">Download</a>`
                            : `<span style="color: var(--text-muted); font-style: italic;">No file</span>`
                        }
                    </td>
                </tr>`;
            });
        }
        tbody.innerHTML = html;
    } catch (error) {
        console.error("Error loading student assignments:", error);
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--danger);">Failed to load assignments: ${escapeHTML(error.message)}</td></tr>`;
    }
}

// ─── Delete Student Assignment ───────────────────────────────────────────────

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
        // Fetch assignment first to get file storage path and verify teacher ownership
        const snapshot = await getDocs(query(collection(db, "studentAssignments")));
        const docSnapshot = snapshot.docs.find(d => d.id === firestoreId);

        if (!docSnapshot) {
            alert("Assignment record not found.");
            return;
        }

        const assignment = docSnapshot.data();

        // Security check: "Teachers cannot edit another teacher's assignments."
        if (assignment.teacherId !== teacher.id) {
            alert("Permission denied. You can only delete assignments that you uploaded.");
            return;
        }

        // 1. Delete from Firebase Storage if path is saved
        if (assignment.fileStoragePath) {
            const fileRef = ref(storage, assignment.fileStoragePath);
            try {
                await deleteObject(fileRef);
            } catch (err) {
                // If file does not exist, log it but continue deleting DB record
                console.warn("Storage file deletion warning:", err);
            }
        }

        // 2. Delete from Firestore
        await deleteDoc(doc(db, "studentAssignments", firestoreId));

        alert("Assignment deleted successfully.");
        await loadTeacherAssignmentsList();
    } catch (error) {
        console.error("Delete operation failed:", error);
        alert(`Delete operation failed: ${error.message}`);
    }
}

// ─── Expose & Setup Listeners ────────────────────────────────────────────────

window.deleteStudentAssignment = deleteStudentAssignment;

const uploadForm = document.getElementById("assignmentUploadForm");
// Guard: teacherAssignments.js sets window.__cloudinaryFormOwner = true when it
// claims the upload form. Skip this listener if that module is already running.
if (uploadForm && !window.__cloudinaryFormOwner) {
    uploadForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const currentAssignment = JSON.parse(localStorage.getItem("currentTeachingAssignment"));
        const teacher = JSON.parse(localStorage.getItem("loggedInTeacher"));

        if (!currentAssignment || !teacher) {
            alert("Active class information or teacher session not found.");
            return;
        }

        const titleInput = document.getElementById("assignmentTitle");
        const descInput = document.getElementById("assignmentDesc");
        const dueDateInput = document.getElementById("assignmentDueDate");
        const fileInput = document.getElementById("assignmentFile");
        const uploadBtn = document.getElementById("uploadBtn");

        const progressContainer = document.getElementById("uploadProgressContainer");
        const progressBar = document.getElementById("uploadProgressBar");
        const progressText = document.getElementById("uploadProgressText");
        const statusMsg = document.getElementById("uploadStatusMessage");

        const title = titleInput.value.trim();
        const description = descInput.value.trim();
        const dueDate = dueDateInput.value;
        const file = fileInput.files[0];

        if (!title || !description || !dueDate || !file) {
            alert("All fields are required.");
            return;
        }

        // Validate File Size (<= 20 MB)
        const MAX_SIZE = 20 * 1024 * 1024;
        if (file.size > MAX_SIZE) {
            alert("File is too large. Max size is 20MB.");
            return;
        }

        // Validate File Type (PDF, DOC, DOCX, TXT)
        const allowedExtensions = ["pdf", "doc", "docx", "txt"];
        const fileExt = file.name.split(".").pop().toLowerCase();
        if (!allowedExtensions.includes(fileExt)) {
            alert("Unsupported format. Please upload PDF, DOC, DOCX, or TXT.");
            return;
        }

        try {
            await loadSections();
            const section = sections.find(s => s.id === currentAssignment.sectionId);
            if (!section) {
                alert("Selected section was not found.");
                return;
            }
            const courseId = section.courseId;

            // Show progress state
            progressContainer.style.display = "block";
            progressBar.style.width = "0%";
            progressText.textContent = "0%";
            statusMsg.style.display = "none";
            uploadBtn.disabled = true;

            const timestamp = Date.now();
            const storagePath = `assignments/${courseId}/${currentAssignment.sectionId}/${currentAssignment.subjectId}/${timestamp}_${file.name}`;
            const fileRef = ref(storage, storagePath);

            const uploadTask = uploadBytesResumable(fileRef, file);

            uploadTask.on("state_changed",
                (snapshot) => {
                    const progress = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                    progressBar.style.width = `${progress}%`;
                    progressText.textContent = `${progress}%`;
                },
                (error) => {
                    console.error("Storage upload task error:", error);
                    uploadBtn.disabled = false;
                    progressContainer.style.display = "none";
                    statusMsg.style.color = "var(--danger)";
                    statusMsg.textContent = `Upload failed: ${error.message}`;
                    statusMsg.style.display = "block";
                    alert(`Upload failed: ${error.message}`);
                },
                async () => {
                    try {
                        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);

                        // Save document to Firestore
                        const docRef = await addDoc(collection(db, "studentAssignments"), {
                            assignmentId: "",
                            title,
                            description,
                            courseId,
                            sectionId: currentAssignment.sectionId,
                            subjectId: currentAssignment.subjectId,
                            teacherId: teacher.id,
                            teacherName: teacher.name,
                            dueDate,
                            fileName: file.name,
                            fileType: fileExt,
                            fileSize: file.size,
                            fileURL: downloadURL,
                            fileStoragePath: storagePath,
                            createdAt: timestamp
                        });

                        // Update assignmentId to match Firestore document ID
                        await updateDoc(doc(db, "studentAssignments", docRef.id), {
                            assignmentId: docRef.id
                        });

                        statusMsg.style.color = "var(--success)";
                        statusMsg.textContent = "Upload successful!";
                        statusMsg.style.display = "block";
                        
                        alert("Assignment uploaded successfully!");
                        
                        // Reset fields
                        titleInput.value = "";
                        descInput.value = "";
                        dueDateInput.value = "";
                        fileInput.value = "";

                        // Restore UI state
                        progressContainer.style.display = "none";
                        uploadBtn.disabled = false;

                        // Refresh uploaded assignments list
                        await loadTeacherAssignmentsList();
                    } catch (err) {
                        console.error("Firestore database write error:", err);
                        statusMsg.style.color = "var(--danger)";
                        statusMsg.textContent = `File uploaded, but database record failed: ${err.message}`;
                        statusMsg.style.display = "block";
                        uploadBtn.disabled = false;
                        alert(`File uploaded, but database record failed: ${err.message}`);
                    }
                }
            );
        } catch (err) {
            console.error("General form submit handler error:", err);
            alert("Error: " + err.message);
        }
    });
}

// Bootstrap components on page load based on DOM presence and auth resolution
onAuthStateChanged(auth, (user) => {
    if (user) {
        if (document.getElementById("activeClassDetails")) {
            loadActiveClassInfo().then(loadTeacherAssignmentsList);
        }
        if (document.getElementById("studentAssignmentsTableBody")) {
            loadStudentAssignmentsList();
        }
    }
});
