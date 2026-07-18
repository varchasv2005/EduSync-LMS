// ─── assignments.js ─────────────────────────────────────────────

// ─── teacherAssignment.js ───────────────────────────────────────

import {
    db,
    collection,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    doc
} from "./firebase.js";

import {
    teachers,
    loadTeachers
} from "./teachers.js";

import {
    subjects,
    loadSubjects
} from "./subjects.js";

import {
    sections,
    loadSections
} from "./sections.js";

import {
    courses,
    loadCourses
} from "./courses.js";

export const assignments = [];

let editingAssignment = null;

export async function initializeTeacherAssignments() {

    await loadCourses();

    await loadSections();

    await loadSubjects();

    await loadTeachers();

    populateTeacherDropdown();

    populateSubjectDropdown();

    populateSectionDropdown();

    await loadAssignments();

}

function populateTeacherDropdown() {

    const select =
        document.getElementById("teacherSelect");

    if (!select) return;

    select.innerHTML =
        `<option value="">Select Teacher</option>`;

    teachers.forEach(teacher => {

        select.innerHTML += `

            <option value="${teacher.id}">

                ${teacher.name}

            </option>

        `;

    });

}

function populateSubjectDropdown() {

    const select =
        document.getElementById("subjectSelect");

    if (!select) return;

    select.innerHTML =
        `<option value="">Select Subject</option>`;

    subjects.forEach(subject => {

        select.innerHTML += `

            <option value="${subject.id}">

                ${subject.name}

            </option>

        `;

    });

}

function populateSectionDropdown() {

    const select =
        document.getElementById("sectionSelect");

    if (!select) return;

    select.innerHTML =
        `<option value="">Select Section</option>`;

    sections.forEach(section => {

        const course =
            courses.find(
                c => c.id === section.courseId
            );

        select.innerHTML += `

            <option value="${section.id}">

                ${course ? course.name : "Unknown"}

                • Semester ${section.semester}

                • Section ${section.section}

            </option>

        `;

    });

}

if (document.getElementById("teacherSelect")) {

    initializeTeacherAssignments();

}

export async function saveAssignment() {

    const teacherId =
        document.getElementById("teacherSelect").value;

    const subjectId =
        document.getElementById("subjectSelect").value;

    const sectionId =
        document.getElementById("sectionSelect").value;

    if (!teacherId || !subjectId || !sectionId) {

        alert("Please select Teacher, Subject and Section.");

        return;

    }

    const duplicate = assignments.some(a =>

        a.firestoreId !== editingAssignment?.firestoreId &&

        a.teacherId === teacherId &&

        a.subjectId === subjectId &&

        a.sectionId === sectionId

    );

    if (duplicate) {

        alert("This assignment already exists.");

        return;

    }

    if (editingAssignment) {

        await updateDoc(

            doc(
                db,
                "teacherAssignments",
                editingAssignment.firestoreId
            ),

            {

                teacherId,
                subjectId,
                sectionId

            }

        );

        alert("Assignment updated successfully.");

    }

    else {

        await addDoc(

            collection(
                db,
                "teacherAssignments"
            ),

            {

                teacherId,
                subjectId,
                sectionId,
                createdAt: Date.now()

            }

        );

        alert("Assignment created successfully.");

    }

    editingAssignment = null;

    document.getElementById("teacherSelect").value = "";

    document.getElementById("subjectSelect").value = "";

    document.getElementById("sectionSelect").value = "";

    document.getElementById("saveAssignmentButton").textContent =
        "Assign";

    document.getElementById("cancelAssignmentButton").style.display =
        "none";

    await loadAssignments();

}

export function cancelAssignmentEdit() {

    editingAssignment = null;

    document.getElementById("teacherSelect").value = "";

    document.getElementById("subjectSelect").value = "";

    document.getElementById("sectionSelect").value = "";

    document.getElementById("saveAssignmentButton").textContent =
        "Assign";

    document.getElementById("cancelAssignmentButton").style.display =
        "none";

}

export async function loadAssignments() {

    const snapshot =
        await getDocs(
            collection(db, "teacherAssignments")
        );

    assignments.length = 0;

    snapshot.forEach(docSnapshot => {

        assignments.push({

            firestoreId: docSnapshot.id,

            ...docSnapshot.data()

        });

    });

    displayAssignments();

}

export function displayAssignments() {

    const tbody =
        document.getElementById(
            "assignmentTableBody"
        );

    if (!tbody) return;

    tbody.innerHTML = "";

    assignments.forEach(assignment => {

        const teacher =
            teachers.find(
                t => t.id === assignment.teacherId
            );

        const subject =
            subjects.find(
                s => s.id === assignment.subjectId
            );

        const section =
            sections.find(
                s => s.id === assignment.sectionId
            );

        const course =
            section
                ? courses.find(
                    c => c.id === section.courseId
                )
                : null;

        tbody.innerHTML += `

        <tr>

            <td>

                ${teacher ? teacher.name : "Unknown"}

            </td>

            <td>

                ${subject ? subject.name : "Unknown"}

            </td>

            <td>

                ${
                    section && course

                    ?

                    `${course.name}
                    • Semester ${section.semester}
                    • Section ${section.section}`

                    :

                    "Unknown"

                }

            </td>

            <td>

                <button
                    onclick="editAssignment('${assignment.firestoreId}')">

                    Edit

                </button>

                <button
                    onclick="deleteAssignment('${assignment.firestoreId}')">

                    Delete

                </button>

            </td>

        </tr>

        `;

    });

}

export function editAssignment(firestoreId) {

    const assignment =
        assignments.find(
            a => a.firestoreId === firestoreId
        );

    if (!assignment) return;

    editingAssignment = assignment;

    document.getElementById("teacherSelect").value =
        assignment.teacherId;

    document.getElementById("subjectSelect").value =
        assignment.subjectId;

    document.getElementById("sectionSelect").value =
        assignment.sectionId;

    document.getElementById("saveAssignmentButton").textContent =
        "Save Changes";

    document.getElementById("cancelAssignmentButton").style.display =
        "inline-block";

}

export async function deleteAssignment(firestoreId) {

    const assignment =
        assignments.find(
            a => a.firestoreId === firestoreId
        );

    if (!assignment) return;

    const teacher =
        teachers.find(
            t => t.id === assignment.teacherId
        );

    const subject =
        subjects.find(
            s => s.id === assignment.subjectId
        );

    const section =
        sections.find(
            s => s.id === assignment.sectionId
        );

    const course =
        section
            ? courses.find(
                c => c.id === section.courseId
            )
            : null;

    const assignmentName =
        `${teacher ? teacher.name : "Unknown"} → ${subject ? subject.name : "Unknown"} → ${course ? course.name : "Unknown"} • Semester ${section ? section.semester : "-"} • Section ${section ? section.section : "-"}`;

    if (!confirm(`Delete this assignment?\n\n${assignmentName}`)) {
        return;
    }

    await deleteDoc(
        doc(
            db,
            "teacherAssignments",
            firestoreId
        )
    );

    await loadAssignments();

    alert("Assignment deleted successfully.");

}

export async function loadTeacherAssignments() {

    const container =
        document.getElementById("assignmentList");

    if (!container) return;

    const teacher =
        JSON.parse(
            localStorage.getItem("loggedInTeacher")
        );

    if (!teacher) {

        window.location.href = "login.html";

        return;

    }

    await loadCourses();
    await loadSections();
    await loadSubjects();
    await loadAssignments();

    container.innerHTML = "";

    const myAssignments = assignments.filter(

        assignment =>

            assignment.teacherId === teacher.id

    );

    if (myAssignments.length === 0) {

        container.innerHTML = `

            <p>

                No teaching assignments found.

            </p>

        `;

        return;

    }

    myAssignments.forEach(assignment => {

        const subject =
            subjects.find(

                s =>

                    s.id === assignment.subjectId

            );

        const section =
            sections.find(

                s =>

                    s.id === assignment.sectionId

            );

        const course =
            section
                ? courses.find(

                    c =>

                        c.id === section.courseId

                )
                : null;

        container.innerHTML += `

        <div class="card">

            <h2>

                ${subject ? subject.name : "Unknown Subject"}

            </h2>

            <p>

                ${course ? course.name : "Unknown Course"}

            </p>

            <p>

                Semester ${section ? section.semester : "-"}

            </p>

            <p>

                Section ${section ? section.section : "-"}

            </p>

            <button

                onclick="openTeachingAssignment('${assignment.firestoreId}')">

                Open

            </button>

        </div>

        `;

    });

}

export function openTeachingAssignment(firestoreId) {

    const assignment = assignments.find(

        a =>

            a.firestoreId === firestoreId

    );

    if (!assignment) return;

    localStorage.setItem(

        "currentTeachingAssignment",

        JSON.stringify(assignment)

    );

    window.location.href =

        "teacher-dashboard.html";

}

window.saveAssignment = saveAssignment;
window.cancelAssignmentEdit = cancelAssignmentEdit;
window.editAssignment = editAssignment;
window.deleteAssignment = deleteAssignment;
window.openTeachingAssignment = openTeachingAssignment;