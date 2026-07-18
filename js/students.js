// ─── students.js ───────────────────────────────────────────────────────────
// The shared student roster (state used by nearly every other module) plus
// the Registered Students list page (student-list.html): search/filter
// table and the view/edit/delete modal. Also owns the app bootstrap that
// loads the roster on every page load.

import { db, collection, getDocs, doc, updateDoc, deleteDoc } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { loadChatList, openChat } from "./teacher.js";
import { loadStudentContacts, loadStudentChat } from "./student.js";
import { currentStudentId } from "./chat.js";
import {
    sections,
    loadSections
} from "./sections.js";

import {
    courses,
    loadCourses
} from "./courses.js";

// ─── Shared state ─────────────────────────────────────────────────────────────
export const students = [];
export let studentsLoaded = false;

// ─── Load all students from Database ────────────────────────────────────────
export async function loadStudents(forceRefresh = false) {

    await loadCourses();

    await loadSections();
    
    if (studentsLoaded && !forceRefresh) {
        return students;
    }

    const snapshot = await getDocs(collection(db, "students"));

    students.length = 0;

    snapshot.docs.forEach(doc => {
        students.push({
            firestoreId: doc.id,
            ...doc.data()
        });
    });

    studentsLoaded = true;

    if (document.getElementById("tableBody")) {
        displayStudents();
    }

    return students;
}

// ─── Student list: display with search + filter (student-list.html) ───────────
export function displayStudents() {
    const tableBody = document.getElementById("tableBody");
    if (!tableBody) return;

    const searchText = document.getElementById("searchBox")?.value.toLowerCase().trim() || "";
    const selectedCourse = document.getElementById("courseFilter")?.value || "";

    let html = "";
    students.forEach(student => {
        const section =
            sections.find(
                s => s.id === student.sectionId
            );

        const course =
            section
                ? courses.find(
                    c => c.id === section.courseId
                )
                : null;

        const searchableText = `
            ${student.id}
            ${student.name}
            ${student.username}
            ${student.email}
            ${course ? course.name : ""}
            ${section ? section.section : ""}
            ${section ? section.semester : ""}
        `.toLowerCase();

        const matchesSearch = searchableText.includes(searchText);
        const matchesCourse = selectedCourse === "" || (course && course.name === selectedCourse);
        if (!matchesSearch || !matchesCourse) return;

        html += `
        <tr>
            <td>${escapeHTML(student.id)}</td>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.username)}</td>
            <td>${escapeHTML(student.email)}</td>
            <td>
                ${
                    course
                        ? `${escapeHTML(course.name)}
                        • Semester ${section.semester}
                        • Section ${escapeHTML(section.section)}`
                        : "Unknown"
                }
            </td>
            <td>
                <button onclick="viewStudent('${escapeHTML(student.id)}')">View Details</button>
            </td>
        </tr>
        `;
    });
    tableBody.innerHTML = html;
}

// ─── View student modal ───────────────────────────────────────────────────────
export function viewStudent(id) {
    const student = students.find(s => s.id === id);
    if (!student) return;

    const section = sections.find(s => s.id === student.sectionId);
    const course = section ? courses.find(c => c.id === section.courseId) : null;

    document.getElementById("studentDetails").innerHTML = `
        <div class="profile-header-section" style="padding: 10px 0; margin-bottom: 16px;">
            <div class="profile-avatar-container" style="width: 100px; height: 100px; margin-bottom: 10px;">
                <img class="profile-avatar-img" src="${student.profileImage || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(student.name)}`}" alt="Avatar">
            </div>
            <h2>${escapeHTML(student.name)}</h2>
            <div style="font-weight:600; color:var(--text-muted);">Student ID: ${escapeHTML(student.id)}</div>
        </div>

        <div class="profile-details-layout" style="max-height: 480px; overflow-y: auto; padding-right: 8px;">
            <!-- Category 1 & 3: Personal & Contact -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Personal & Contact</h3>
                <p><strong>Gender:</strong> ${escapeHTML(student.gender || "-")}</p>
                <p><strong>DOB:</strong> ${escapeHTML(student.dob || "-")}</p>
                <p><strong>Place of Birth:</strong> ${escapeHTML(student.placeOfBirth || "-")}</p>
                <p><strong>Nationality:</strong> ${escapeHTML(student.nationality || "-")}</p>
                <p><strong>Religion:</strong> ${escapeHTML(student.religion || "-")}</p>
                <p><strong>Category/Caste:</strong> ${escapeHTML(student.category || "-")}</p>
                <p><strong>Disability Status:</strong> ${escapeHTML(student.disabilityStatus || "-")}</p>
                <hr style="margin: 8px 0;">
                <p><strong>Mobile Number:</strong> ${escapeHTML(student.phone || "-")}</p>
                <p><strong>Alternate Mobile:</strong> ${escapeHTML(student.alternatePhone || "-")}</p>
                <p><strong>Personal Email:</strong> ${escapeHTML(student.personalEmail || "-")}</p>
                <p><strong>Permanent Address:</strong> ${escapeHTML(student.permanentAddress || "-")}</p>
                <p><strong>Correspondence Address:</strong> ${escapeHTML(student.correspondenceAddress || "-")}</p>
                <p><strong>City / State / Country:</strong> ${escapeHTML(student.city || "-")}, ${escapeHTML(student.state || "-")}, ${escapeHTML(student.country || "-")}</p>
                <p><strong>Postal Code:</strong> ${escapeHTML(student.postalCode || "-")}</p>
            </div>

            <!-- Category 4 & 9: Guardian & Medical -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Guardian & Medical</h3>
                <p><strong>Father's Name:</strong> ${escapeHTML(student.fatherName || "-")}</p>
                <p><strong>Mother's Name:</strong> ${escapeHTML(student.motherName || "-")}</p>
                <p><strong>Guardian's Name:</strong> ${escapeHTML(student.guardianName || "-")} (${escapeHTML(student.guardianRelationship || "-")})</p>
                <p><strong>Parent Occupation:</strong> ${escapeHTML(student.parentOccupation || "-")}</p>
                <p><strong>Parent Email:</strong> ${escapeHTML(student.parentEmail || "-")}</p>
                <p><strong>Parent Phone:</strong> ${escapeHTML(student.parentPhone || "-")}</p>
                <p><strong>Guardian Address:</strong> ${escapeHTML(student.guardianAddress || "-")}</p>
                <p><strong>Emergency Contact:</strong> ${escapeHTML(student.emergencyContact || "-")}</p>
                <hr style="margin: 8px 0;">
                <p><strong>Blood Group:</strong> ${escapeHTML(student.bloodGroup || "-")}</p>
                <p><strong>Allergies:</strong> ${escapeHTML(student.allergies || "-")}</p>
                <p><strong>Existing Medical Conditions:</strong> ${escapeHTML(student.medicalConditions || "-")}</p>
                <p><strong>Regular Medications:</strong> ${escapeHTML(student.regularMedications || "-")}</p>
                <p><strong>Emergency Medical Contact:</strong> ${escapeHTML(student.emergencyMedicalContact || "-")}</p>
            </div>

            <!-- Category 5, 7, 8: Academic, Course & Tracking -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Academic & Tracking</h3>
                <p><strong>Program / Specialization:</strong> ${escapeHTML(student.program || "-")} • ${escapeHTML(student.specialization || "-")}</p>
                <p><strong>Department / Branch:</strong> ${escapeHTML(student.department || "-")} • ${escapeHTML(student.branch || "-")}</p>
                <p><strong>Academic Year / Batch:</strong> ${escapeHTML(student.academicYear || "-")} • ${escapeHTML(student.batch || "-")}</p>
                <p><strong>Course / Semester / Section:</strong> ${course ? escapeHTML(course.name) : "Unknown"} • Sem ${section ? section.semester : "-"} • Sec ${section ? escapeHTML(section.section) : "-"}</p>
                <p><strong>Transport Requirement:</strong> ${escapeHTML(student.transportRequirement || "No")}</p>
                <hr style="margin: 8px 0;">
                <p><strong>Attendance Percentage:</strong> <span style="color:var(--success); font-weight:700;">${escapeHTML(student.attendancePercentage || "100%")}</span></p>
                <p><strong>SGPA / CGPA:</strong> ${escapeHTML(student.sgpa || "0.00")} / ${escapeHTML(student.cgpa || "0.00")}</p>
                <p><strong>Credits Earned:</strong> ${escapeHTML(student.creditsEarned || "0")}</p>
                <p><strong>Internal Marks Overview:</strong> ${escapeHTML(student.internalMarks || "N/A")}</p>
                <p><strong>Assignment Submissions:</strong> ${escapeHTML(student.assignmentSubmissions || "0")}</p>
                <p><strong>Exam Registration:</strong> ${escapeHTML(student.examRegistrations || "Pending")}</p>
                <p><strong>Results Status:</strong> ${escapeHTML(student.results || "N/A")}</p>
            </div>

            <!-- Portal Credentials & System Info -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">System & Portal Info</h3>
                <p><strong>Username:</strong> ${escapeHTML(student.username)}</p>
                <p><strong>Portal Email:</strong> ${escapeHTML(student.email)}</p>
                <p><strong>Security Question:</strong> ${escapeHTML(student.securityQuestion || "-")}</p>
                <p><strong>2FA Enabled:</strong> ${escapeHTML(student.twoFactorEnabled || "No")}</p>
                <p><strong>Student UUID:</strong> <span style="font-family:monospace; font-size:0.75rem;">${escapeHTML(student.uid || "-")}</span></p>
                <p><strong>Account Status:</strong> ${escapeHTML(student.accountStatus || "Active")} • <strong>Verification:</strong> ${escapeHTML(student.verificationStatus || "Verified")}</p>
                <p><strong>Registration IP / Device:</strong> ${escapeHTML(student.registrationIp || "127.0.0.1")} / <span style="font-size:0.75rem;">${escapeHTML(student.registrationDevice || "-")}</span></p>
                <p><strong>Created:</strong> ${student.createdAt ? new Date(student.createdAt).toLocaleString() : "-"}</p>
                <p><strong>Last Login:</strong> ${student.lastLogin ? new Date(student.lastLogin).toLocaleString() : "-"}</p>
                <p><strong>Last Updated:</strong> ${student.lastUpdated ? new Date(student.lastUpdated).toLocaleString() : "-"}</p>
                <hr style="margin: 8px 0;">
                <p><strong>Audit Logs:</strong></p>
                <pre style="white-space: pre-wrap; font-family: monospace; font-size: 0.7rem; background: var(--surface); padding: 6px; border-radius: 4px; max-height: 80px; overflow-y: auto; border: 1px solid var(--border);">${escapeHTML(student.auditLogs || "")}</pre>
            </div>
        </div>

        <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px;">
            <button onclick="enableEditing('${escapeHTML(student.id)}')">Edit Details</button>
            <button class="danger" onclick="deleteStudent('${escapeHTML(student.id)}')" style="background: var(--danger);">Delete Student</button>
            <button class="secondaryButton" onclick="closeModal()">Close</button>
        </div>
    `;

    document.getElementById("studentModal").style.display = "block";
}

// ─── Close modal ──────────────────────────────────────────────────────────────
export function closeModal() {
    const modal = document.getElementById("studentModal");
    if (modal) modal.style.display = "none";
}

// ─── Enable editing in modal ──────────────────────────────────────────────────
export function enableEditing(id) {
    const student = students.find(s => s.id === id);
    if (!student) return;

    document.getElementById("studentDetails").innerHTML = `
        <h2>Edit Student Details</h2>
        <div class="profile-details-layout" style="max-height: 480px; overflow-y: auto; padding-right: 8px; text-align: left;">
            
            <!-- Category 1: Personal Details -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Personal Info</h3>
                <label>Full Name</label>
                <input type="text" id="editName" value="${escapeHTML(student.name || "")}" required>
                
                <label>Gender</label>
                <select id="editGender">
                    <option value="">Select Gender</option>
                    <option value="Male" ${student.gender === 'Male' ? 'selected' : ''}>Male</option>
                    <option value="Female" ${student.gender === 'Female' ? 'selected' : ''}>Female</option>
                    <option value="Other" ${student.gender === 'Other' ? 'selected' : ''}>Other</option>
                    <option value="Prefer not to say" ${student.gender === 'Prefer not to say' ? 'selected' : ''}>Prefer not to say</option>
                </select>
                
                <label>Date of Birth</label>
                <input type="date" id="editDob" value="${escapeHTML(student.dob || "")}">
                
                <label>Place of Birth</label>
                <input type="text" id="editPlaceOfBirth" value="${escapeHTML(student.placeOfBirth || "")}">
                
                <label>Nationality</label>
                <input type="text" id="editNationality" value="${escapeHTML(student.nationality || "")}">
                
                <label>Religion</label>
                <input type="text" id="editReligion" value="${escapeHTML(student.religion || "")}">
                
                <label>Category / Caste</label>
                <select id="editCategory">
                    <option value="">Select Category</option>
                    <option value="General" ${student.category === 'General' ? 'selected' : ''}>General</option>
                    <option value="OBC" ${student.category === 'OBC' ? 'selected' : ''}>OBC</option>
                    <option value="SC" ${student.category === 'SC' ? 'selected' : ''}>SC</option>
                    <option value="ST" ${student.category === 'ST' ? 'selected' : ''}>ST</option>
                    <option value="EWS" ${student.category === 'EWS' ? 'selected' : ''}>EWS</option>
                </select>
                
                <label>Disability Status</label>
                <select id="editDisabilityStatus">
                    <option value="No" ${student.disabilityStatus === 'No' ? 'selected' : ''}>No</option>
                    <option value="Yes" ${student.disabilityStatus === 'Yes' ? 'selected' : ''}>Yes</option>
                </select>
            </div>

            <!-- Category 3: Contact Details -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Contact Info</h3>
                <label>Mobile Number (10 digits)</label>
                <input type="tel" id="editPhone" value="${escapeHTML(student.phone || "")}" placeholder="10-digit number" required>
                
                <label>Alternate Mobile (10 digits)</label>
                <input type="tel" id="editAlternatePhone" value="${escapeHTML(student.alternatePhone || "")}" placeholder="10-digit number">
                
                <label>Personal Email</label>
                <input type="email" id="editPersonalEmail" value="${escapeHTML(student.personalEmail || "")}">
                
                <label>Permanent Address</label>
                <textarea id="editPermanentAddress">${escapeHTML(student.permanentAddress || "")}</textarea>
                
                <label>Correspondence Address</label>
                <textarea id="editCorrespondenceAddress">${escapeHTML(student.correspondenceAddress || "")}</textarea>
                <label style="display:inline-flex; align-items:center; gap:6px; font-weight:normal; font-size:0.8rem; margin: 4px 0 10px;">
                    <input type="checkbox" id="sameAddressCheck" style="width:auto; margin:0;"> Same as Permanent Address
                </label>
                
                <label>City</label>
                <input type="text" id="editCity" value="${escapeHTML(student.city || "")}">
                <label>State</label>
                <input type="text" id="editState" value="${escapeHTML(student.state || "")}">
                <label>Country</label>
                <input type="text" id="editCountry" value="${escapeHTML(student.country || "")}">
                <label>Postal Code</label>
                <input type="text" id="editPostalCode" value="${escapeHTML(student.postalCode || "")}">
            </div>

            <!-- Category 4: Parent / Guardian Info -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Guardian Info</h3>
                <label>Father's Name</label>
                <input type="text" id="editFatherName" value="${escapeHTML(student.fatherName || "")}">
                
                <label>Mother's Name</label>
                <input type="text" id="editMotherName" value="${escapeHTML(student.motherName || "")}">
                
                <label>Guardian Name</label>
                <input type="text" id="editGuardianName" value="${escapeHTML(student.guardianName || "")}">
                
                <label>Guardian Relationship</label>
                <input type="text" id="editGuardianRelationship" value="${escapeHTML(student.guardianRelationship || "")}">
                
                <label>Parent Occupation</label>
                <input type="text" id="editParentOccupation" value="${escapeHTML(student.parentOccupation || "")}">
                
                <label>Parent Email</label>
                <input type="email" id="editParentEmail" value="${escapeHTML(student.parentEmail || "")}">
                
                <label>Parent Phone (10 digits)</label>
                <input type="tel" id="editParentPhone" value="${escapeHTML(student.parentPhone || "")}" placeholder="10-digit number">
                
                <label>Guardian Address</label>
                <textarea id="editGuardianAddress">${escapeHTML(student.guardianAddress || "")}</textarea>
                <label style="display:inline-flex; align-items:center; gap:6px; font-weight:normal; font-size:0.8rem; margin: 4px 0 10px;">
                    <input type="checkbox" id="sameGuardianAddressCheck" style="width:auto; margin:0;"> Same as Permanent Address
                </label>
                
                <label>Emergency Contact Info</label>
                <input type="text" id="editEmergencyContact" value="${escapeHTML(student.emergencyContact || "")}">
            </div>

            <!-- Category 5, 7: Academic & Course details -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Academic & Course</h3>
                <label>Department</label>
                <input type="text" id="editDepartment" value="${escapeHTML(student.department || "")}">
                
                <label>Branch / Program</label>
                <input type="text" id="editBranch" value="${escapeHTML(student.branch || "")}">
                
                <label>Program Type (B.Tech, BBA etc.)</label>
                <input type="text" id="editProgram" value="${escapeHTML(student.program || "")}">
                
                <label>Specialization</label>
                <input type="text" id="editSpecialization" value="${escapeHTML(student.specialization || "")}">
                
                <label>Academic Year</label>
                <input type="text" id="editAcademicYear" value="${escapeHTML(student.academicYear || "")}">
                
                <label>Batch</label>
                <input type="text" id="editBatch" value="${escapeHTML(student.batch || "")}">
                
                <label>Transport Requirement</label>
                <select id="editTransportRequirement">
                    <option value="No" ${student.transportRequirement === 'No' ? 'selected' : ''}>No</option>
                    <option value="Yes" ${student.transportRequirement === 'Yes' ? 'selected' : ''}>Yes</option>
                </select>

                <label>Assigned Section</label>
                <select id="editSection" required></select>
            </div>

            <!-- Category 9 & 15: Medical & Credentials -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Medical & Portal</h3>
                <label>Blood Group</label>
                <select id="editBloodGroup">
                    <option value="">Select Blood Group</option>
                    <option value="A+" ${student.bloodGroup === 'A+' ? 'selected' : ''}>A+</option>
                    <option value="A-" ${student.bloodGroup === 'A-' ? 'selected' : ''}>A-</option>
                    <option value="B+" ${student.bloodGroup === 'B+' ? 'selected' : ''}>B+</option>
                    <option value="B-" ${student.bloodGroup === 'B-' ? 'selected' : ''}>B-</option>
                    <option value="AB+" ${student.bloodGroup === 'AB+' ? 'selected' : ''}>AB+</option>
                    <option value="AB-" ${student.bloodGroup === 'AB-' ? 'selected' : ''}>AB-</option>
                    <option value="O+" ${student.bloodGroup === 'O+' ? 'selected' : ''}>O+</option>
                    <option value="O-" ${student.bloodGroup === 'O-' ? 'selected' : ''}>O-</option>
                </select>

                <label>Allergies</label>
                <input type="text" id="editAllergies" value="${escapeHTML(student.allergies || "")}">

                <label>Existing Medical Conditions</label>
                <input type="text" id="editMedicalConditions" value="${escapeHTML(student.medicalConditions || "")}">

                <label>Regular Medications</label>
                <input type="text" id="editRegularMedications" value="${escapeHTML(student.regularMedications || "")}">

                <label>Emergency Medical Contact</label>
                <input type="text" id="editEmergencyMedicalContact" value="${escapeHTML(student.emergencyMedicalContact || "")}">

                <hr style="margin: 12px 0;">

                <label>Username</label>
                <input type="text" id="editUsername" value="${escapeHTML(student.username)}" required>

                <label>Student Email Address</label>
                <input type="email" id="editEmail" value="${escapeHTML(student.email)}" required>

                <label>Security Question</label>
                <input type="text" id="editSecurityQuestion" value="${escapeHTML(student.securityQuestion || "")}">

                <label>Two-Factor Auth</label>
                <select id="editTwoFactor">
                    <option value="No" ${student.twoFactorEnabled === 'No' ? 'selected' : ''}>No</option>
                    <option value="Yes" ${student.twoFactorEnabled === 'Yes' ? 'selected' : ''}>Yes</option>
                </select>
            </div>

            <!-- Category 8 & 20: Attendance, Tracking & System -->
            <div class="profile-info-group">
                <h3 class="profile-section-title">Admin Tracking & System</h3>
                <label>Attendance Percentage</label>
                <input type="text" id="editAttendancePercentage" value="${escapeHTML(student.attendancePercentage || "100%")}">

                <label>Internal Marks</label>
                <input type="text" id="editInternalMarks" value="${escapeHTML(student.internalMarks || "N/A")}">

                <label>Assignment Submissions Count</label>
                <input type="number" id="editSubmissions" value="${student.assignmentSubmissions || 0}">

                <label>Exam Registration Status</label>
                <input type="text" id="editExamReg" value="${escapeHTML(student.examRegistrations || "Pending")}">

                <label>Results Status</label>
                <input type="text" id="editResults" value="${escapeHTML(student.results || "N/A")}">

                <label>SGPA</label>
                <input type="text" id="editSgpa" value="${escapeHTML(student.sgpa || "0.00")}">

                <label>CGPA</label>
                <input type="text" id="editCgpa" value="${escapeHTML(student.cgpa || "0.00")}">

                <label>Credits Earned</label>
                <input type="number" id="editCredits" value="${student.creditsEarned || 0}">

                <hr style="margin: 12px 0;">

                <label>Account Status</label>
                <select id="editAccountStatus">
                    <option value="Active" ${student.accountStatus === 'Active' ? 'selected' : ''}>Active</option>
                    <option value="Suspended" ${student.accountStatus === 'Suspended' ? 'selected' : ''}>Suspended</option>
                    <option value="Inactive" ${student.accountStatus === 'Inactive' ? 'selected' : ''}>Inactive</option>
                </select>

                <label>Verification Status</label>
                <select id="editVerificationStatus">
                    <option value="Verified" ${student.verificationStatus === 'Verified' ? 'selected' : ''}>Verified</option>
                    <option value="Pending" ${student.verificationStatus === 'Pending' ? 'selected' : ''}>Pending</option>
                    <option value="Rejected" ${student.verificationStatus === 'Rejected' ? 'selected' : ''}>Rejected</option>
                </select>
            </div>

        </div>

        <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px;">
            <button onclick="saveStudent('${escapeHTML(student.id)}')">Save Changes</button>
            <button class="secondaryButton" onclick="viewStudent('${escapeHTML(student.id)}')">Cancel</button>
        </div>
    `;

    populateEditSectionDropdown(student.sectionId);

    // Address sync inside modal
    document.getElementById("sameAddressCheck").addEventListener("change", (e) => {
        if (e.target.checked) {
            document.getElementById("editCorrespondenceAddress").value = document.getElementById("editPermanentAddress").value;
        }
    });

    document.getElementById("sameGuardianAddressCheck").addEventListener("change", (e) => {
        if (e.target.checked) {
            document.getElementById("editGuardianAddress").value = document.getElementById("editPermanentAddress").value;
        }
    });

    document.getElementById("studentModal").style.display = "block";
}

function populateEditSectionDropdown(selectedSectionId) {
    const select = document.getElementById("editSection");
    if (!select) return;

    select.innerHTML = `<option value="">Select Section</option>`;

    sections.forEach(section => {
        const course = courses.find(c => c.id === section.courseId);

        select.innerHTML += `
            <option value="${section.id}">
                ${course ? course.name : "Unknown"}
                • Semester ${section.semester}
                • Section ${section.section}
            </option>
        `;
    });
    select.value = selectedSectionId;
}

// ─── Save student edits ───────────────────────────────────────────────────────
export async function saveStudent(id) {
    const student = students.find(s => s.id === id);
    if (!student) return;

    // Retrieve values
    const name = document.getElementById("editName").value.trim();
    const gender = document.getElementById("editGender").value;
    const dob = document.getElementById("editDob").value;
    const placeOfBirth = document.getElementById("editPlaceOfBirth").value.trim();
    const nationality = document.getElementById("editNationality").value.trim();
    const religion = document.getElementById("editReligion").value.trim();
    const category = document.getElementById("editCategory").value;
    const disabilityStatus = document.getElementById("editDisabilityStatus").value;

    const phone = document.getElementById("editPhone").value.trim();
    const alternatePhone = document.getElementById("editAlternatePhone").value.trim();
    const personalEmail = document.getElementById("editPersonalEmail").value.trim();
    const permanentAddress = document.getElementById("editPermanentAddress").value.trim();
    const correspondenceAddress = document.getElementById("editCorrespondenceAddress").value.trim();
    const city = document.getElementById("editCity").value.trim();
    const state = document.getElementById("editState").value.trim();
    const country = document.getElementById("editCountry").value.trim();
    const postalCode = document.getElementById("editPostalCode").value.trim();

    const fatherName = document.getElementById("editFatherName").value.trim();
    const motherName = document.getElementById("editMotherName").value.trim();
    const guardianName = document.getElementById("editGuardianName").value.trim();
    const guardianRelationship = document.getElementById("editGuardianRelationship").value.trim();
    const parentOccupation = document.getElementById("editParentOccupation").value.trim();
    const parentEmail = document.getElementById("editParentEmail").value.trim();
    const parentPhone = document.getElementById("editParentPhone").value.trim();
    const guardianAddress = document.getElementById("editGuardianAddress").value.trim();
    const emergencyContact = document.getElementById("editEmergencyContact").value.trim();

    const department = document.getElementById("editDepartment").value.trim();
    const branch = document.getElementById("editBranch").value.trim();
    const program = document.getElementById("editProgram").value.trim();
    const specialization = document.getElementById("editSpecialization").value.trim();
    const academicYear = document.getElementById("editAcademicYear").value.trim();
    const batch = document.getElementById("editBatch").value.trim();
    const transportRequirement = document.getElementById("editTransportRequirement").value;
    const sectionId = document.getElementById("editSection").value;

    const bloodGroup = document.getElementById("editBloodGroup").value;
    const allergies = document.getElementById("editAllergies").value.trim();
    const medicalConditions = document.getElementById("editMedicalConditions").value.trim();
    const regularMedications = document.getElementById("editRegularMedications").value.trim();
    const emergencyMedicalContact = document.getElementById("editEmergencyMedicalContact").value.trim();

    const username = document.getElementById("editUsername").value.trim();
    const email = document.getElementById("editEmail").value.trim();
    const securityQuestion = document.getElementById("editSecurityQuestion").value.trim();
    const twoFactorEnabled = document.getElementById("editTwoFactor").value;

    const attendancePercentage = document.getElementById("editAttendancePercentage").value.trim();
    const internalMarks = document.getElementById("editInternalMarks").value.trim();
    const assignmentSubmissions = parseInt(document.getElementById("editSubmissions").value, 10) || 0;
    const examRegistrations = document.getElementById("editExamReg").value.trim();
    const results = document.getElementById("editResults").value.trim();
    const sgpa = document.getElementById("editSgpa").value.trim();
    const cgpa = document.getElementById("editCgpa").value.trim();
    const creditsEarned = parseInt(document.getElementById("editCredits").value, 10) || 0;

    const accountStatus = document.getElementById("editAccountStatus").value;
    const verificationStatus = document.getElementById("editVerificationStatus").value;

    if (!name || !username || !email || !sectionId) {
        alert("Please fill all required fields.");
        return;
    }

    // Phone validations
    const phonePattern = /^\d{10}$/;
    if (!phonePattern.test(phone)) {
        alert("Student Mobile Number must be exactly 10 digits.");
        return;
    }

    if (alternatePhone !== "" && !phonePattern.test(alternatePhone)) {
        alert("Alternate Mobile Number must be exactly 10 digits.");
        return;
    }

    if (parentPhone !== "" && !phonePattern.test(parentPhone)) {
        alert("Parent / Guardian Phone Number must be exactly 10 digits.");
        return;
    }

    let auditLogs = student.auditLogs || "";
    auditLogs += `\nUpdated by Admin/Teacher on ${new Date().toLocaleString()}`;

    const updateObj = {
        name, gender, dob, placeOfBirth, nationality, religion, category, disabilityStatus,
        phone, alternatePhone, personalEmail, permanentAddress, correspondenceAddress, city, state, country, postalCode,
        fatherName, motherName, guardianName, guardianRelationship, parentOccupation, parentEmail, parentPhone, guardianAddress, emergencyContact,
        department, branch, program, specialization, academicYear, batch, transportRequirement, sectionId,
        bloodGroup, allergies, medicalConditions, regularMedications, emergencyMedicalContact,
        username, email, securityQuestion, twoFactorEnabled,
        attendancePercentage, internalMarks, assignmentSubmissions, examRegistrations, results, sgpa, cgpa, creditsEarned,
        accountStatus, verificationStatus, auditLogs,
        lastUpdated: Date.now()
    };

    if (student.firestoreId) {
        await updateDoc(doc(db, "students", student.firestoreId), updateObj);
    }

    await loadStudents(true);
    closeModal();
    alert("Student updated successfully.");
}

// ─── Delete student ───────────────────────────────────────────────────────────
export async function deleteStudent(id) {
    if (!confirm("Delete this student?")) return;

    const student = students.find(s => s.id === id);
    if (student && student.firestoreId) {
        await deleteDoc(doc(db, "students", student.firestoreId));
    }

    await loadStudents(true);
    closeModal();
}

// ─── Expose functions used by inline onclick="" attributes in HTML ─────────────
window.displayStudents = displayStudents;
window.viewStudent     = viewStudent;
window.closeModal      = closeModal;
window.enableEditing   = enableEditing;
window.saveStudent     = saveStudent;
window.deleteStudent   = deleteStudent;

if (document.getElementById("tableBody")) {
    loadStudents();
}