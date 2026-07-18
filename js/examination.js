// ─── examination.js ──────────────────────────────────────────────────────────
// Examination module logic: create exams, record grades/marks, calculate SGPA/CGPA.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { sections, loadSections } from "./sections.js";
import { courses, loadCourses } from "./courses.js";
import { subjects, loadSubjects } from "./subjects.js";
import { students, loadStudents } from "./students.js";

export async function createExam(exam) {
    await addDoc(collection(db, "exams"), {
        ...exam,
        createdAt: Date.now()
    });
}

export async function getExams() {
    const snap = await getDocs(collection(db, "exams"));
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getExamMarks(studentId) {
    const q = query(
        collection(db, "examMarks"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function saveStudentMarks(markRecord) {
    const q = query(
        collection(db, "examMarks"),
        where("examId", "==", markRecord.examId),
        where("studentId", "==", markRecord.studentId),
        where("subjectId", "==", markRecord.subjectId)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        await updateDoc(doc(db, "examMarks", snap.docs[0].id), {
            marksObtained: markRecord.marksObtained,
            grade: markRecord.grade,
            remarks: markRecord.remarks,
            lastUpdated: Date.now()
        });
    } else {
        await addDoc(collection(db, "examMarks"), {
            ...markRecord,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        });
    }
}

// Convert marks percentage to Grade Points (10-point scale)
export function calculateGradePoint(percentage) {
    if (percentage >= 90) return { grade: "O", points: 10 };
    if (percentage >= 80) return { grade: "A+", points: 9 };
    if (percentage >= 70) return { grade: "A", points: 8 };
    if (percentage >= 60) return { grade: "B+", points: 7 };
    if (percentage >= 50) return { grade: "B", points: 6 };
    if (percentage >= 40) return { grade: "C", points: 5 };
    return { grade: "F", points: 0 };
}

// Render student exam results dashboard
export async function renderStudentGradesPage() {
    const gradesContainer = document.getElementById("studentGradesContainer");
    if (!gradesContainer) return;

    const role = localStorage.getItem("userRole");
    if (role !== "student") return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        console.warn("Student profile not loaded in session yet.");
        return;
    }

    await Promise.all([loadSections(), loadCourses(), loadSubjects()]);

    const examList = await getExams();
    const marksList = await getExamMarks(student.id);

    // Calculate overall SGPA/CGPA based on End Semester scores (default 4 credits per subject)
    const endSemExams = examList.filter(e => e.name.toLowerCase().includes("end"));
    const endSemIds = endSemExams.map(e => e.firestoreId);
    
    const relevantMarks = marksList.filter(m => endSemIds.includes(m.examId) || m.examName?.toLowerCase().includes("end"));

    let totalCredits = 0;
    let totalGradePoints = 0;

    relevantMarks.forEach(m => {
        const percentage = (m.marksObtained / (m.totalMarks || 100)) * 100;
        const gp = calculateGradePoint(percentage);
        const credits = 4; // Assume constant credits per subject
        totalCredits += credits;
        totalGradePoints += gp.points * credits;
    });

    const sgpa = totalCredits > 0 ? (totalGradePoints / totalCredits).toFixed(2) : "0.00";
    const cgpa = totalCredits > 0 ? (totalGradePoints / totalCredits).toFixed(2) : "0.00"; // Assuming single sem records fallback

    // Display summary metrics
    const sgpaEl = document.getElementById("gradeSgpaVal");
    const cgpaEl = document.getElementById("gradeCgpaVal");
    const creditsEl = document.getElementById("gradeCreditsVal");

    if (sgpaEl) sgpaEl.textContent = sgpa;
    if (cgpaEl) cgpaEl.textContent = cgpa;
    if (creditsEl) creditsEl.textContent = totalCredits;

    // Auto-update student document and localStorage with calculated GPA/CGPA
    if (student.cgpa !== cgpa || student.sgpa !== sgpa) {
        student.cgpa = cgpa;
        student.sgpa = sgpa;
        localStorage.setItem("loggedInStudent", JSON.stringify(student));
        // Update Firestore in background
        const studentQuery = query(
            collection(db, "students"),
            where("id", "==", student.id)
        );
        getDocs(studentQuery).then(snap => {
            if (!snap.empty) {
                updateDoc(doc(db, "students", snap.docs[0].id), {
                    cgpa: cgpa,
                    sgpa: sgpa
                });
            }
        }).catch(err => console.error("Error updating GPA in database:", err));
    }

    // Render list of grades
    const gradesBody = document.getElementById("studentGradesTableBody");
    if (gradesBody) {
        if (marksList.length === 0) {
            gradesBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No examination marks uploaded yet.</td></tr>`;
            return;
        }

        let html = "";
        marksList.forEach(m => {
            const subjectName = subjects.find(s => s.id === m.subjectId)?.name || m.subjectId;
            const examName = examList.find(e => e.firestoreId === m.examId)?.name || m.examName || "Term Exam";
            
            html += `
                <tr>
                    <td>${escapeHTML(examName)}</td>
                    <td>${escapeHTML(subjectName)}</td>
                    <td>${escapeHTML(String(m.marksObtained))} / ${escapeHTML(String(m.totalMarks))}</td>
                    <td style="font-weight:600;">${escapeHTML(m.grade || "N/A")}</td>
                    <td>${escapeHTML(m.remarks || "-")}</td>
                    <td>${new Date(m.lastUpdated || m.createdAt).toLocaleDateString()}</td>
                </tr>
            `;
        });
        gradesBody.innerHTML = html;
    }
}

// Render teacher grading panel page
export async function renderTeacherGradesPage() {
    const teacherGrades = document.getElementById("teacherGradesContainer");
    if (!teacherGrades) return;

    const role = localStorage.getItem("userRole");
    if (role !== "teacher") return;

    await Promise.all([loadSections(), loadCourses(), loadSubjects(), loadStudents()]);

    const selectExam = document.getElementById("gradingExamSelect");
    const selectSubject = document.getElementById("gradingSubjectSelect");
    const selectSection = document.getElementById("gradingSectionSelect");
    const rosterBody = document.getElementById("gradingRosterBody");

    // Populate exams dropdown
    if (selectExam && selectExam.options.length <= 1) {
        const exams = await getExams();
        exams.forEach(e => {
            const opt = document.createElement("option");
            opt.value = e.firestoreId;
            opt.textContent = `${e.name} (${courses.find(c => c.id === e.courseId)?.name || e.courseId})`;
            opt.setAttribute("data-course-id", e.courseId);
            opt.setAttribute("data-total-marks", e.totalMarks);
            selectExam.appendChild(opt);
        });
    }

    // Populate sections dropdown
    if (selectSection && selectSection.options.length <= 1) {
        sections.forEach(sec => {
            const crs = courses.find(c => c.id === sec.courseId);
            const opt = document.createElement("option");
            opt.value = sec.id;
            opt.textContent = `${crs ? crs.name : "Unknown"} • Sem ${sec.semester} • Sec ${sec.section}`;
            opt.setAttribute("data-course-id", sec.courseId);
            selectSection.appendChild(opt);
        });
    }

    // Populate subjects dropdown
    if (selectSubject && selectSubject.options.length <= 1) {
        subjects.forEach(sub => {
            const opt = document.createElement("option");
            opt.value = sub.id;
            opt.textContent = `${sub.name} [${sub.code || ""}]`;
            selectSubject.appendChild(opt);
        });
    }

    window.loadGradingRoster = async function() {
        const examId = selectExam.value;
        const subId = selectSubject.value;
        const secId = selectSection.value;

        if (!examId || !subId || !secId) {
            alert("Please select all parameters.");
            return;
        }

        const selectedExamOpt = selectExam.options[selectExam.selectedIndex];
        const examCourseId = selectedExamOpt.getAttribute("data-course-id");
        const selectedSecOpt = selectSection.options[selectSection.selectedIndex];
        const secCourseId = selectedSecOpt.getAttribute("data-course-id");

        if (examCourseId !== secCourseId) {
            alert("Warning: The selected exam course and student section course do not match.");
        }

        rosterBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">Loading grading list...</td></tr>`;

        const secStudents = students.filter(s => s.sectionId === secId);
        if (secStudents.length === 0) {
            rosterBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No registered students in this section.</td></tr>`;
            return;
        }

        const totalMarks = parseInt(selectedExamOpt.getAttribute("data-total-marks"), 10) || 100;

        // Load existing marks
        const q = query(
            collection(db, "examMarks"),
            where("examId", "==", examId),
            where("subjectId", "==", subId)
        );
        const existingSnap = await getDocs(q);
        const existingMarks = existingSnap.docs.map(d => d.data());

        let html = "";
        secStudents.forEach(stu => {
            const matchMark = existingMarks.find(m => m.studentId === stu.id);
            const valMarks = matchMark ? matchMark.marksObtained : "";
            const valRemarks = matchMark ? matchMark.remarks : "";
            const valGrade = matchMark ? matchMark.grade : "N/A";

            html += `
                <tr data-student-id="${escapeHTML(stu.id)}">
                    <td>${escapeHTML(stu.id)}</td>
                    <td>${escapeHTML(stu.name)}</td>
                    <td>
                        <input type="number" class="marksInput" value="${valMarks}" max="${totalMarks}" min="0" placeholder="Max ${totalMarks}" style="width:100px; padding:4px;" oninput="updateGradeOnFly(this, ${totalMarks})">
                    </td>
                    <td class="gradeCell" style="font-weight:600; color:var(--primary);">${escapeHTML(valGrade)}</td>
                    <td>
                        <input type="text" class="remarksInput" value="${escapeHTML(valRemarks)}" placeholder="Remarks" style="padding:4px; width:100%;">
                    </td>
                </tr>
            `;
        });
        rosterBody.innerHTML = html;
    };

    window.updateGradeOnFly = function(input, maxMarks) {
        const marks = parseFloat(input.value);
        const row = input.parentElement.parentElement;
        const gradeCell = row.querySelector(".gradeCell");
        if (isNaN(marks) || marks < 0 || marks > maxMarks) {
            gradeCell.textContent = "N/A";
            return;
        }
        const percentage = (marks / maxMarks) * 100;
        gradeCell.textContent = calculateGradePoint(percentage).grade;
    };

    window.submitGradingRoster = async function() {
        const examId = selectExam.value;
        const subId = selectSubject.value;
        const secId = selectSection.value;
        const rows = document.querySelectorAll("#gradingRosterBody tr");

        if (rows.length === 0 || !examId) {
            alert("No roster loaded.");
            return;
        }

        const selectedExamOpt = selectExam.options[selectExam.selectedIndex];
        const totalMarks = parseInt(selectedExamOpt.getAttribute("data-total-marks"), 10) || 100;
        const examName = selectedExamOpt.textContent;

        try {
            const submitBtn = document.getElementById("submitGradingBtn");
            submitBtn.textContent = "Uploading Marks...";
            submitBtn.disabled = true;

            for (const r of rows) {
                const stuId = r.getAttribute("data-student-id");
                const marksInput = r.querySelector(".marksInput");
                const marksVal = parseFloat(marksInput.value);
                const remarks = r.querySelector(".remarksInput").value.trim();
                const grade = r.querySelector(".gradeCell").textContent;

                if (stuId && !isNaN(marksVal)) {
                    await saveStudentMarks({
                        examId,
                        examName,
                        studentId: stuId,
                        subjectId: subId,
                        sectionId: secId,
                        marksObtained: marksVal,
                        totalMarks,
                        grade,
                        remarks
                    });
                }
            }

            alert("Marks uploaded successfully!");
            loadGradingRoster();
        } catch (err) {
            alert("Error saving marks: " + err.message);
        } finally {
            const submitBtn = document.getElementById("submitGradingBtn");
            submitBtn.textContent = "Submit Marks Sheet";
            submitBtn.disabled = false;
        }
    };
}

// Render admin exam scheduler
export async function renderAdminExamScheduler() {
    const adminExams = document.getElementById("adminExamsScheduler");
    if (!adminExams) return;

    const role = localStorage.getItem("userRole");
    if (role !== "admin") return;

    await loadCourses();

    const courseSelect = document.getElementById("schedulerCourseSelect");
    if (courseSelect && courseSelect.options.length <= 1) {
        courses.forEach(c => {
            const opt = document.createElement("option");
            opt.value = c.id;
            opt.textContent = c.name;
            courseSelect.appendChild(opt);
        });
    }

    const examListBody = document.getElementById("schedulerExamListBody");

    window.loadExamsTable = async function() {
        const exams = await getExams();
        if (exams.length === 0) {
            examListBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No exams scheduled yet.</td></tr>`;
            return;
        }

        let html = "";
        exams.forEach(e => {
            const cName = courses.find(c => c.id === e.courseId)?.name || e.courseId;
            html += `
                <tr>
                    <td>${escapeHTML(e.name)}</td>
                    <td>${escapeHTML(cName)}</td>
                    <td>${escapeHTML(String(e.totalMarks))}</td>
                    <td>${escapeHTML(e.date)}</td>
                    <td>Scheduled</td>
                </tr>
            `;
        });
        examListBody.innerHTML = html;
    };

    window.submitCreateExam = async function(e) {
        e.preventDefault();
        const name = document.getElementById("examNameInput").value.trim();
        const courseId = courseSelect.value;
        const totalMarks = parseInt(document.getElementById("examTotalMarksInput").value, 10) || 100;
        const date = document.getElementById("examDateInput").value;

        if (!name || !courseId || !date) {
            alert("Please fill all inputs.");
            return;
        }

        try {
            await createExam({ name, courseId, totalMarks, date });
            alert("Exam created successfully!");
            document.getElementById("examCreationForm").reset();
            loadExamsTable();
        } catch (err) {
            alert("Error creating exam: " + err.message);
        }
    };

    const form = document.getElementById("examCreationForm");
    if (form) {
        form.addEventListener("submit", submitCreateExam);
    }

    loadExamsTable();
}

// Auto-run view handlers
if (document.getElementById("studentGradesContainer")) {
    renderStudentGradesPage();
}
if (document.getElementById("teacherGradesContainer")) {
    renderTeacherGradesPage();
}
if (document.getElementById("adminExamsScheduler")) {
    renderAdminExamScheduler();
}
