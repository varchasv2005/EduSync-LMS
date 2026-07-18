import {
    db,
    collection,
    addDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    doc
} from "./firebase.js";

import { courses, loadCourses as loadCourseList } from "./courses.js";

export async function populateSectionDropdown(selectId) {

    await loadCourseList();

    await loadSections();

    const select =
        document.getElementById(selectId);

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

            ${course.name}
            •
            Semester ${section.semester}
            •
            Section ${section.section}

        </option>

        `;

    });

}

export const sections = [];

let editingSection = null;

export async function loadCourses() {

    await loadCourseList();

    const courseSelect =
        document.getElementById("courseSelect");

    if (!courseSelect) return;

    courseSelect.innerHTML =
        `<option value="">Select Course</option>`;

    courses.forEach(course => {

        courseSelect.innerHTML += `

        <option value="${course.id}">

            ${course.name}

        </option>

        `;

    });

}

function populateSemesters() {

    const courseId =
        document.getElementById("courseSelect").value;

    const semesterSelect =
        document.getElementById("semesterSelect");

    semesterSelect.innerHTML =
        `<option value="">Select Semester</option>`;

    if (!courseId) return;

    const course =
        courses.find(c => c.id === courseId);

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

export async function loadSections() {

    const snapshot = await getDocs(
        collection(db, "sections")
    );

    sections.length = 0;

    snapshot.docs.forEach(doc => {

        sections.push({

            firestoreId: doc.id,

            ...doc.data()

        });

    });

    displaySections();

}

export function displaySections() {

    const tbody =
        document.getElementById("sectionTableBody");

    if (!tbody) return;

    let html = "";

    sections.forEach(section => {

        const course =
            courses.find(c => c.id === section.courseId);

        html += `

        <tr>

            <td>${section.id}</td>

            <td>${course ? course.name : "Unknown"}</td>

            <td>${section.semester}</td>

            <td>${section.section}</td>

            <td>

                <button
                    onclick="editSection('${section.id}')">

                    Edit

                </button>

                <button
                    onclick="deleteSection('${section.id}')">

                    Delete

                </button>

            </td>

        </tr>

        `;

    });

    tbody.innerHTML = html;

}

export async function addSection() {

    const courseId =
        document.getElementById("courseSelect").value;

    const semester = parseInt(
        document.getElementById("semesterSelect").value
    );

    const section =
        document.getElementById("sectionLetter").value;

    if (!courseId || !semester || !section) {

        alert("Please fill all fields.");

        return;

    }

    await loadSections();

    // Prevent duplicates
    if (

        sections.some(s =>

            s.courseId === courseId &&
            s.semester === semester &&
            s.section === section

        )

    ) {

        alert("This section already exists.");

        return;

    }

    let maxNumber = 0;

    sections.forEach(sec => {

        if (

            sec.id &&
            sec.id.startsWith("SEC")

        ) {

            const number = parseInt(

                sec.id.replace("SEC", ""),

                10

            );

            if (

                !isNaN(number) &&
                number > maxNumber

            ) {

                maxNumber = number;

            }

        }

    });

    const sectionId =
        "SEC" +
        String(maxNumber + 1).padStart(4, "0");

    await addDoc(

        collection(db, "sections"),

        {

            id: sectionId,

            courseId,

            semester,

            section,

            createdAt: Date.now()

        }

    );

    document.getElementById("courseSelect").value = "";
    document.getElementById("semesterSelect").innerHTML =
        `<option value="">Select Semester</option>`;
    document.getElementById("sectionLetter").value = "";

    await loadSections();

    alert("Section added successfully.");

}

export function editSection(id) {

    const section =
        sections.find(s => s.id === id);

    if (!section) return;

    editingSection = section;

    document.getElementById("courseSelect").value =
        section.courseId;

    populateSemesters();

    document.getElementById("semesterSelect").value =
        section.semester;

    document.getElementById("sectionLetter").value =
        section.section;

    document.getElementById("addSectionButton").style.display =
        "none";

    document.getElementById("saveSectionButton").style.display =
        "inline-block";

    document.getElementById("cancelSectionButton").style.display =
        "inline-block";

}

export async function saveSection() {

    if (!editingSection) return;

    const courseId =
        document.getElementById("courseSelect").value;

    const semester =
        parseInt(
            document.getElementById("semesterSelect").value
        );

    const section =
        document.getElementById("sectionLetter").value;

    if (!courseId || !semester || !section) {

        alert("Please fill all fields.");

        return;

    }

    // Prevent duplicate section
    if (

        sections.some(s =>

            s.id !== editingSection.id &&

            s.courseId === courseId &&

            s.semester === semester &&

            s.section === section

        )

    ) {

        alert("This section already exists.");

        return;

    }

    await updateDoc(

        doc(
            db,
            "sections",
            editingSection.firestoreId
        ),

        {

            courseId,

            semester,

            section

        }

    );

    await loadSections();

    cancelSectionEdit();

    alert("Section updated successfully.");

}

export function cancelSectionEdit() {

    editingSection = null;

    document.getElementById("courseSelect").value = "";

    document.getElementById("semesterSelect").innerHTML =
        `<option value="">Select Semester</option>`;

    document.getElementById("sectionLetter").value = "";

    document.getElementById("addSectionButton").style.display =
        "inline-block";

    document.getElementById("saveSectionButton").style.display =
        "none";

    document.getElementById("cancelSectionButton").style.display =
        "none";
    document.getElementById("courseSelect").focus();
}

export async function deleteSection(id) {

    const section =
        sections.find(s => s.id === id);

    if (!section) return;

    const course =
        courses.find(c => c.id === section.courseId);

    const sectionName =
        `${course ? course.name : "Unknown"} • Semester ${section.semester} • Section ${section.section}`;

    if (
        !confirm(
            `Delete "${sectionName}"?`
        )
    ) {
        return;
    }

    await deleteDoc(

        doc(
            db,
            "sections",
            section.firestoreId
        )

    );

    await loadSections();

    alert("Section deleted successfully.");

}

window.addSection = addSection;
window.editSection = editSection;
window.saveSection = saveSection;
window.cancelSectionEdit = cancelSectionEdit;
window.deleteSection = deleteSection;

const courseSelect =
    document.getElementById("courseSelect");

if (courseSelect) {

    courseSelect.addEventListener(
        "change",
        populateSemesters
    );

}

if(document.getElementById("sectionTableBody")){

    (async () => {
        await loadCourses();
        await loadSections();
    })();

}
