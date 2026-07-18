import {
    db,
    collection,
    addDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    doc
} from "./firebase.js";

export const courses = [];

let editingCourse = null;

export async function loadCourses() {

    const snapshot = await getDocs(
        collection(db, "courses")
    );

    courses.length = 0;

    snapshot.docs.forEach(doc => {

        courses.push({

            firestoreId: doc.id,

            ...doc.data()

        });

    });

    if (document.getElementById("courseTableBody")) {
        displayCourses();
    }

}

export function displayCourses() {

    const tableBody =
        document.getElementById("courseTableBody");

    if (!tableBody) return;

    let html = "";

    courses.forEach(course => {

        html += `

        <tr>

            <td>${course.id}</td>

            <td>${course.name}</td>

            <td>${course.totalSemesters}</td>

            <td>

                <button
                    onclick="editCourse('${course.id}')">
                    Edit
                </button>

                <button
                    onclick="deleteCourse('${course.id}')">
                    Delete
                </button>

            </td>

        </tr>

        `;

    });

    tableBody.innerHTML = html;

}

export async function addCourse() {

    const name =
        document.getElementById("courseName")
            .value
            .trim();

    const totalSemesters = parseInt(
        document.getElementById("courseDuration").value
    );

    if (!name || !totalSemesters) {
        alert("Please fill all fields.");
        return;
    }

    await loadCourses();

    if (
        courses.some(
            c => c.name.toLowerCase() === name.toLowerCase()
        )
    ) {
        alert("Course already exists.");
        return;
    }

    let maxNumber = 0;

    courses.forEach(course => {

        if (
            course.id &&
            course.id.startsWith("CRS")
        ) {

            const number = parseInt(
                course.id.replace("CRS", ""),
                10
            );

            if (!isNaN(number) && number > maxNumber) {
                maxNumber = number;
            }

        }

    });

    const courseId =
        "CRS" +
        String(maxNumber + 1).padStart(4, "0");

    await addDoc(
        collection(db, "courses"),
        {

            id: courseId,

            name,

            totalSemesters,

            createdAt: Date.now()

        }
    );

    document.getElementById("courseName").value = "";
    document.getElementById("courseDuration").value = "";

    await loadCourses();

    alert("Course added successfully.");

}

export function editCourse(id) {

    const course =
        courses.find(c => c.id === id);

    if (!course) return;

    editingCourse = course;

    document.getElementById("courseName").value =
        course.name;

    document.getElementById("courseDuration").value =
        course.totalSemesters;

    document.getElementById("addCourseButton").style.display =
        "none";

    document.getElementById("saveCourseButton").style.display =
        "inline-block";

    document.getElementById("cancelCourseButton").style.display =
        "inline-block";

}

export async function saveCourse() {

    if (!editingCourse) return;

    const name =
        document.getElementById("courseName")
            .value
            .trim();

    const totalSemesters = parseInt(
        document.getElementById("courseDuration").value
    );

    if (!name || !totalSemesters) {
        alert("Please fill all fields.");
        return;
    }

    if (
        courses.some(
            c =>
                c.id !== editingCourse.id &&
                c.name.toLowerCase() === name.toLowerCase()
        )
    ) {
        alert("Course already exists.");
        return;
    }

    await updateDoc(

        doc(
            db,
            "courses",
            editingCourse.firestoreId
        ),

        {

            name,

            totalSemesters

        }

    );

    await loadCourses();

    cancelCourseEdit();

    alert("Course updated successfully.");

}

export function cancelCourseEdit() {

    editingCourse = null;

    document.getElementById("courseName").value = "";
    document.getElementById("courseDuration").value = "";

    document.getElementById("addCourseButton").style.display =
        "inline-block";

    document.getElementById("saveCourseButton").style.display =
        "none";

    document.getElementById("cancelCourseButton").style.display =
        "none";

}

export async function deleteCourse(id) {

    const course =
        courses.find(c => c.id === id);

    if (!course) return;

    if (
        !confirm(
            `Delete "${course.name}"?`
        )
    ) {
        return;
    }

    await deleteDoc(

        doc(
            db,
            "courses",
            course.firestoreId
        )

    );

    await loadCourses();

    alert("Course deleted successfully.");

}

window.addCourse = addCourse;
window.editCourse = editCourse;
window.saveCourse = saveCourse;
window.cancelCourseEdit = cancelCourseEdit;
window.deleteCourse = deleteCourse;

if (document.getElementById("courseTableBody")) {
    loadCourses();
}