import {
    courses,
    loadCourses as loadCourseList
} from "./courses.js";

// ─── subjects.js ───────────────────────────────────────────────

import {
    db,
    collection,
    addDoc,
    getDocs,
    doc,
    updateDoc,
    deleteDoc
} from "./firebase.js";

export const subjects = [];
let editingSubject = null;

export async function loadSubjects() {

    const snapshot = await getDocs(
        collection(db, "subjects")
    );

    subjects.length = 0;

    snapshot.docs.forEach(doc => {

        subjects.push({

            firestoreId: doc.id,

            ...doc.data()

        });

    });

    if (document.getElementById("subjectTableBody")) {
        displaySubjects();
    }

}

export function displaySubjects() {
    
    const tableBody =
        document.getElementById("subjectTableBody");

    if (!tableBody) return;

    let html = "";

    subjects.forEach(subject => {

        const course =
            courses.find(
                c => c.id === subject.courseId
            );

        html += `

        <tr>

            <td>${subject.id}</td>

            <td>${course ? course.name : "Unknown"}</td>

            <td>${subject.semester}</td>

            <td>${subject.name}</td>

            <td>${subject.code}</td>

            <td>

                <button
                    onclick="editSubject('${subject.id}')">

                    Edit

                </button>

                <button
                    onclick="deleteSubject('${subject.id}')">

                    Delete

                </button>

            </td>

        </tr>

        `;

    });

    tableBody.innerHTML = html;

}

export async function addSubject() {

    const courseId =
        document.getElementById("subjectCourse").value;

    const semester =
        parseInt(
            document.getElementById("subjectSemester").value
        );
    const name =
        document.getElementById("subjectName")
            .value
            .trim();

    const code =
        document.getElementById("subjectCode")
            .value
            .trim()
            .toUpperCase();

    if (!name || !code || !courseId || !semester) {
        alert("Please fill all fields.");
        return;
    }

    await loadSubjects();

    // Duplicate subject name
    if (
        subjects.some(
            s => s.name.toLowerCase() === name.toLowerCase()
        )
    ) {
        alert("Subject name already exists.");
        return;
    }

    // Duplicate subject code
    if (
        subjects.some(
            s => s.code.toLowerCase() === code.toLowerCase()
        )
    ) {
        alert("Subject code already exists.");
        return;
    }

    let maxNumber = 0;

    subjects.forEach(subject => {

        if (
            subject.id &&
            subject.id.startsWith("SUB")
        ) {

            const number = parseInt(
                subject.id.replace("SUB", ""),
                10
            );

            if (!isNaN(number) && number > maxNumber) {
                maxNumber = number;
            }

        }

    });

    const subjectId =
        "SUB" +
        String(maxNumber + 1).padStart(4, "0");

    const subject = {

        id: subjectId,

        courseId,

        semester,

        name,

        code,

        createdAt: Date.now()

    }

    await addDoc(
        collection(db, "subjects"),
        subject
    );

    document.getElementById("subjectName").value = "";
    document.getElementById("subjectCode").value = "";

    await loadSubjects();

    alert("Subject added successfully.");

}

export function editSubject(id) {

    const subject =
        subjects.find(s => s.id === id);

    if (!subject) return;

    editingSubject = subject;

    document.getElementById("subjectCourse").value =
        subject.courseId;

    populateSemesterDropdown();

    document.getElementById("subjectSemester").value =
        subject.semester;

    document.getElementById("subjectName").value =
        subject.name;

    document.getElementById("subjectCode").value =
        subject.code;

    document.getElementById("addSubjectButton").style.display =
        "none";

    document.getElementById("saveSubjectButton").style.display =
        "inline-block";

    document.getElementById("cancelEditButton").style.display =
        "inline-block";

}

export async function saveSubject() {

    if (!editingSubject) return;

    const courseId =
        document.getElementById("subjectCourse").value;

    const semester = parseInt(
        document.getElementById("subjectSemester").value
    );
    const name = document
        .getElementById("subjectName")
        .value
        .trim();

    const code = document
        .getElementById("subjectCode")
        .value
        .trim()
        .toUpperCase();

    if (!name || !code || !courseId || !semester) {
        alert("Please fill all fields.");
        return;
    }

    // Prevent duplicate names
    if (
        subjects.some(
            s =>
                s.id !== editingSubject.id &&
                s.name.toLowerCase() === name.toLowerCase()
        )
    ) {
        alert("Subject name already exists.");
        return;
    }

    // Prevent duplicate codes
    if (
        subjects.some(
            s =>
                s.id !== editingSubject.id &&
                s.code.toLowerCase() === code.toLowerCase()
        )
    ) {
        alert("Subject code already exists.");
        return;
    }

    await updateDoc(

        doc(
            db,
            "subjects",
            editingSubject.firestoreId
        ),

        {

            courseId,

            semester,

            name,

            code

        }

    );

    await loadSubjects();

    cancelSubjectEdit();

    alert("Subject updated successfully.");

}

export function cancelSubjectEdit() {

    editingSubject = null;

    document.getElementById("subjectName").value = "";

    document.getElementById("subjectCode").value = "";

    document.getElementById("subjectCourse").value = "";

    document.getElementById("subjectSemester").innerHTML =
        `<option value="">Select Semester</option>`;

    document.getElementById("addSubjectButton").style.display =
        "inline-block";

    document.getElementById("saveSubjectButton").style.display =
        "none";

    document.getElementById("cancelEditButton").style.display =
        "none";

}

export async function deleteSubject(id) {

    const subject =
        subjects.find(s => s.id === id);

    if (!subject) return;

    if (
        !confirm(
            `Delete "${subject.name}"?`
        )
    ) {
        return;
    }

    await deleteDoc(

        doc(
            db,
            "subjects",
            subject.firestoreId
        )

    );

    await loadSubjects();

    alert("Subject deleted successfully.");

}

window.addSubject = addSubject;
window.editSubject = editSubject;
window.saveSubject = saveSubject;
window.cancelSubjectEdit = cancelSubjectEdit;
window.deleteSubject = deleteSubject;

const courseDropdown =
    document.getElementById("subjectCourse");

if(courseDropdown){

    courseDropdown.addEventListener(
        "change",
        populateSemesterDropdown
    );

}

if(document.getElementById("subjectTableBody")){

    (async () => {
        await populateCourseDropdown();
        await loadSubjects();
    })();

}

async function populateCourseDropdown() {

    await loadCourseList();

    const select =
        document.getElementById("subjectCourse");

    if (!select) return;

    select.innerHTML =
        `<option value="">Select Course</option>`;

    courses.forEach(course => {

        select.innerHTML += `

        <option value="${course.id}">

            ${course.name}

        </option>

        `;

    });

}

function populateSemesterDropdown() {

    const courseId =
        document.getElementById("subjectCourse").value;

    const semesterSelect =
        document.getElementById("subjectSemester");

    semesterSelect.innerHTML =
        `<option value="">Select Semester</option>`;

    if (!courseId) return;

    const course =
        courses.find(
            c => c.id === courseId
        );

    if (!course) return;

    for (

        let semester = 1;

        semester <= course.totalSemesters;

        semester++

    ) {

        semesterSelect.innerHTML += `

        <option value="${semester}">

            Semester ${semester}

        </option>

        `;

    }

}