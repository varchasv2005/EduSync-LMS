// ─── profile.js ────────────────────────────────────────────────────────────
// Student profile page (student-profile.html): view details + inline edit
// of all personal, identity, contact, parent, academic, course, and medical information.

import {
    db,
    doc,
    updateDoc,
    collection,
    getDocs,
    query,
    where,
    limit
} from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { sections, loadSections } from "./sections.js";
import { courses, loadCourses as loadCourseList } from "./courses.js";

const profileName = document.getElementById("profileName");
if (profileName) {
    (async () => {
        const uid = localStorage.getItem("loggedInUid");

        const q = query(
            collection(db, "students"),
            where("uid", "==", uid),
            limit(1)
        );

        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            alert("Student not found.");
            window.location.href = "login.html";
            return;
        }

        const student = {
            firestoreId: snapshot.docs[0].id,
            ...snapshot.docs[0].data()
        };

        // Load section and course details dynamically
        await loadCourseList();
        await loadSections();
        const section = sections.find(s => s.id === student.sectionId);
        const course = section ? courses.find(c => c.id === section.courseId) : null;

        // Custom Cloudinary image uploader logic
        async function uploadProfilePhoto(file) {
            const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
            if (!allowed.includes(file.type)) {
                throw new Error("Only JPEG, PNG, WEBP, GIF, and SVG images are allowed.");
            }
            if (file.size > 5 * 1024 * 1024) {
                throw new Error("Maximum image size is 5 MB.");
            }

            const formData = new FormData();
            formData.append("file", file);
            formData.append("upload_preset", "assignment_uploads");
            formData.append("folder", "profiles");

            const response = await fetch(
                `https://api.cloudinary.com/v1_1/n8h1vizb/auto/upload`,
                {
                    method: "POST",
                    body: formData
                }
            );

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error?.message || "Upload failed.");
            }
            return data.secure_url;
        }

        function calculateCompleteness(data) {
            const checklist = [
                { name: "Preferred Name", val: data.preferredName },
                { name: "Gender", val: data.gender },
                { name: "Caste", val: data.caste },
                { name: "Marital Status", val: data.maritalStatus },
                { name: "Annual Income", val: data.annualIncome },
                { name: "Class 10 School", val: data.class10School },
                { name: "Class 10 Board", val: data.class10Board },
                { name: "Class 10 Percentage", val: data.class10Percentage },
                { name: "Class 12 School", val: data.class12School },
                { name: "Class 12 Board", val: data.class12Board },
                { name: "Class 12 Percentage", val: data.class12Percentage }
            ];

            const filled = checklist.filter(f => {
                if (f.val === undefined || f.val === null) return false;
                const s = String(f.val).trim();
                if (s === "" || s === "-" || s === "0" || f.val === 0) return false;
                return true;
            });
            const pct = Math.round((filled.length / checklist.length) * 100);

            document.getElementById("profileCompletenessPercent").textContent = `${pct}%`;
            document.getElementById("profileCompletenessBar").style.width = `${pct}%`;

            const missing = checklist.filter(f => {
                if (f.val === undefined || f.val === null) return true;
                const s = String(f.val).trim();
                return (s === "" || s === "-" || s === "0" || f.val === 0);
            });
            const box = document.getElementById("profileMissingFieldsBox");
            const listSpan = document.getElementById("profileMissingFieldsList");

            if (missing.length > 0 && box && listSpan) {
                box.style.display = "block";
                listSpan.textContent = missing.map(m => m.name).join(", ");
            } else if (box) {
                box.style.display = "none";
            }
        }

        function renderProfile(studentData, sec, crs) {
            const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(studentData.name)}`;
            document.getElementById("profileAvatarImg").src = studentData.profileImage || fallbackAvatar;
            document.getElementById("profileName").textContent = studentData.name;
            document.getElementById("profileStudentId").textContent = `Student ID: ${studentData.id}`;

            // Personal Info
            document.getElementById("profileNameVal").textContent = studentData.name || "-";
            document.getElementById("profilePreferredNameVal").textContent = studentData.preferredName || "-";
            document.getElementById("profileGenderVal").textContent = studentData.gender || "-";
            document.getElementById("profileDobVal").textContent = studentData.dob || "-";
            document.getElementById("profilePlaceOfBirthVal").textContent = studentData.placeOfBirth || "-";
            document.getElementById("profileNationalityVal").textContent = studentData.nationality || "-";
            document.getElementById("profileReligionVal").textContent = studentData.religion || "-";
            document.getElementById("profileCategoryVal").innerHTML = `${studentData.category || "-"} • Caste: ${studentData.caste || "-"}`;
            document.getElementById("profileDisabilityStatusVal").textContent = studentData.disabilityStatus || "-";
            document.getElementById("profileMaritalStatusVal").textContent = studentData.maritalStatus || "-";
            document.getElementById("profileBloodGroupVal").textContent = studentData.bloodGroup || "-";



            // Contact Information
            document.getElementById("profilePhoneVal").textContent = studentData.phone || "-";
            document.getElementById("profileAlternatePhoneVal").textContent = studentData.alternatePhone || "-";
            document.getElementById("profilePersonalEmailVal").textContent = studentData.personalEmail || "-";
            document.getElementById("profilePermanentAddressVal").textContent = studentData.permanentAddress || "-";
            document.getElementById("profileCorrespondenceAddressVal").textContent = studentData.correspondenceAddress || "-";
            document.getElementById("profileCityVal").textContent = studentData.city || "-";
            document.getElementById("profileStateVal").textContent = studentData.state || "-";
            document.getElementById("profileCountryVal").textContent = studentData.country || "-";
            document.getElementById("profilePostalCodeVal").textContent = studentData.postalCode || "-";

            // Parent/Guardian Info
            document.getElementById("profileFatherNameVal").textContent = studentData.fatherName || "-";
            document.getElementById("profileMotherNameVal").textContent = studentData.motherName || "-";
            document.getElementById("profileGuardianNameVal").textContent = studentData.guardianName || "-";
            document.getElementById("profileGuardianRelationshipVal").textContent = studentData.guardianRelationship || "-";
            document.getElementById("profileParentOccupationVal").textContent = studentData.parentOccupation || "-";
            document.getElementById("profileParentEmailVal").textContent = studentData.parentEmail || "-";
            document.getElementById("profileParentPhoneVal").textContent = studentData.parentPhone || "-";
            document.getElementById("profileGuardianAddressVal").textContent = studentData.guardianAddress || "-";
            document.getElementById("profileAnnualIncomeVal").textContent = studentData.annualIncome ? `$${studentData.annualIncome}` : "-";
            document.getElementById("profileEmergencyContactVal").textContent = studentData.emergencyContact || "-";

            // Academic details
            document.getElementById("profileDepartmentVal").textContent = studentData.department || "-";
            document.getElementById("profileBranchVal").textContent = studentData.branch || "-";
            document.getElementById("profileProgramVal").textContent = studentData.program || "-";
            document.getElementById("profileSpecializationVal").textContent = studentData.specialization || "-";
            document.getElementById("profileAcademicYearVal").textContent = studentData.academicYear || "-";
            document.getElementById("profileBatchVal").textContent = studentData.batch || "-";
            document.getElementById("profileCourseVal").textContent = crs ? crs.name : "Not set";
            document.getElementById("profileSemesterVal").textContent = studentData.semester || (sec ? `Semester ${sec.semester}` : "Not set");
            document.getElementById("profileSectionVal").textContent = sec ? `Section ${sec.section}` : "Not set";

            // Academic History
            document.getElementById("profile10SchVal").textContent = studentData.class10School || "-";
            document.getElementById("profile10BdVal").textContent = studentData.class10Board || "-";
            document.getElementById("profile10PctVal").textContent = studentData.class10Percentage || "-";
            document.getElementById("profile12SchVal").textContent = studentData.class12School || "-";
            document.getElementById("profile12BdVal").textContent = studentData.class12Board || "-";
            document.getElementById("profile12PctVal").textContent = studentData.class12Percentage || "-";
            document.getElementById("profilePrevDegreeVal").textContent = studentData.previousDegree || "-";
            document.getElementById("profilePrevCollegeVal").textContent = studentData.previousCollege || "-";


            document.getElementById("profileAllergiesVal").textContent = studentData.allergies || "-";
            document.getElementById("profileMedicalConditionsVal").textContent = studentData.medicalConditions || "-";
            document.getElementById("profileRegularMedicationsVal").textContent = studentData.regularMedications || "-";
            document.getElementById("profileEmergencyMedicalContactVal").textContent = studentData.emergencyMedicalContact || "-";

            // Document URLs
            const docFields = ["docAadhaar", "docPAN", "docPassport", "docClass10", "docClass12", "docMigration", "docTransfer", "docCharacter", "docIncome", "docCaste", "docDisability", "docDomicile", "docMedical"];
            docFields.forEach(f => {
                const el = document.getElementById("docLink" + f.replace("doc", ""));
                if (el) {
                    if (studentData[f]) {
                        el.innerHTML = `<a href="${escapeHTML(studentData[f])}" target="_blank">View File</a>`;
                    } else {
                        el.textContent = "Not Uploaded";
                    }
                }
            });

            calculateCompleteness(studentData);
        }

        renderProfile(student, section, course);

        const editButton = document.getElementById("editProfileButton");
        const cancelButton = document.getElementById("cancelProfileButton");
        const uploadBtn = document.getElementById("uploadPhotoButton");
        const fileInput = document.getElementById("editPhotoFile");
        const imgPreview = document.getElementById("profileAvatarImg");
        const urlInput = document.getElementById("editPhotoUrl");
        let editing = false;

        if (cancelButton) {
            cancelButton.addEventListener("click", () => {
                window.location.reload();
            });
        }

        if (uploadBtn && fileInput && urlInput && imgPreview) {
            uploadBtn.addEventListener("click", () => fileInput.click());

            fileInput.addEventListener("change", () => {
                const file = fileInput.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        imgPreview.src = e.target.result;
                    };
                    reader.readAsDataURL(file);
                }
            });

            urlInput.addEventListener("input", () => {
                if (urlInput.value.trim()) {
                    imgPreview.src = urlInput.value.trim();
                } else {
                    const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(student.name)}`;
                    imgPreview.src = student.profileImage || fallbackAvatar;
                }
            });
        }

        editButton.addEventListener("click", async () => {
            if (!editing) {
                // Show cancel button
                cancelButton.style.display = "block";

                // Turn labels to inputs and highlight mandatory ones
                document.getElementById("profileNameVal").innerHTML =
                    `<input type="text" id="editName" value="${escapeHTML(student.name)}" required minlength="3" style="border: 1px solid var(--primary);">`;
                
                document.getElementById("profilePreferredNameVal").innerHTML =
                    `<input type="text" id="editPreferredName" value="${escapeHTML(student.preferredName || "")}">`;

                const genders = ["Male", "Female", "Other", "Prefer not to say"];
                let genderHtml = `<select id="editGender" required style="border: 1px solid var(--primary);"><option value="">Select Gender</option>`;
                genders.forEach(g => {
                    genderHtml += `<option value="${g}" ${student.gender === g ? "selected" : ""}>${g}</option>`;
                });
                genderHtml += `</select>`;
                document.getElementById("profileGenderVal").innerHTML = genderHtml;

                document.getElementById("profileDobVal").innerHTML =
                    `<input type="date" id="editDob" value="${escapeHTML(student.dob || "")}" required style="border: 1px solid var(--primary);">`;
                document.getElementById("profilePlaceOfBirthVal").innerHTML =
                    `<input type="text" id="editPlaceOfBirth" value="${escapeHTML(student.placeOfBirth || "")}">`;
                document.getElementById("profileNationalityVal").innerHTML =
                    `<input type="text" id="editNationality" value="${escapeHTML(student.nationality || "Indian")}" required style="border: 1px solid var(--primary);">`;
                document.getElementById("profileReligionVal").innerHTML =
                    `<input type="text" id="editReligion" value="${escapeHTML(student.religion || "")}">`;

                const categories = ["General", "OBC", "SC", "ST", "EWS", "Other"];
                let catHtml = `<select id="editCategory" required style="border: 1px solid var(--primary);"><option value="">Select Category</option>`;
                categories.forEach(c => {
                    catHtml += `<option value="${c}" ${student.category === c ? "selected" : ""}>${c}</option>`;
                });
                catHtml += `</select>`;
                
                document.getElementById("profileCategoryVal").innerHTML = `
                    ${catHtml}
                    <input type="text" id="editCaste" value="${escapeHTML(student.caste || "")}" placeholder="Caste" style="margin-top:4px;">
                `;

                const disOptions = ["No", "Yes"];
                let disHtml = `<select id="editDisabilityStatus" required style="border: 1px solid var(--primary);">`;
                disOptions.forEach(d => {
                    disHtml += `<option value="${d}" ${student.disabilityStatus === d ? "selected" : ""}>${d}</option>`;
                });
                disHtml += `</select>`;
                document.getElementById("profileDisabilityStatusVal").innerHTML = disHtml;

                const maritalOptions = ["Single", "Married", "Divorced", "Widowed"];
                let marHtml = `<select id="editMaritalStatus" required style="border: 1px solid var(--primary);"><option value="">Marital Status</option>`;
                maritalOptions.forEach(m => {
                    marHtml += `<option value="${m}" ${student.maritalStatus === m ? "selected" : ""}>${m}</option>`;
                });
                marHtml += `</select>`;
                document.getElementById("profileMaritalStatusVal").innerHTML = marHtml;

                const bgOptions = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
                let bgSelectHtml = `<select id="editBloodGroup" required style="border: 1px solid var(--primary);"><option value="">Select Blood Group</option>`;
                bgOptions.forEach(bg => {
                    bgSelectHtml += `<option value="${bg}" ${student.bloodGroup === bg ? "selected" : ""}>${bg}</option>`;
                });
                bgSelectHtml += `</select>`;
                document.getElementById("profileBloodGroupVal").innerHTML = bgSelectHtml;



                // Contacts inputs
                document.getElementById("profilePhoneVal").innerHTML =
                    `<input type="tel" id="editPhone" value="${escapeHTML(student.phone || "")}" required style="border: 1px solid var(--primary);" placeholder="10-digit number">`;
                document.getElementById("profileAlternatePhoneVal").innerHTML =
                    `<input type="tel" id="editAlternatePhone" value="${escapeHTML(student.alternatePhone || "")}" placeholder="10-digit number">`;
                document.getElementById("profilePersonalEmailVal").innerHTML =
                    `<input type="email" id="editPersonalEmail" value="${escapeHTML(student.personalEmail || "")}" required style="border:1px solid var(--primary);" placeholder="personal email">`;
                document.getElementById("profilePermanentAddressVal").innerHTML =
                    `<textarea id="editPermanentAddress" required style="border: 1px solid var(--primary); min-height:60px;">${escapeHTML(student.permanentAddress || "")}</textarea>`;
                
                document.getElementById("profileCorrespondenceAddressVal").innerHTML = `
                    <textarea id="editCorrespondenceAddress" required style="border: 1px solid var(--primary); min-height:60px;">${escapeHTML(student.correspondenceAddress || "")}</textarea>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-weight:normal; cursor:pointer; font-size:0.8rem; margin-top:4px;">
                        <input type="checkbox" id="sameAddressCheck" style="width:auto; margin:0;"> Same as Permanent Address
                    </label>
                `;

                // City / State / Country
                const permanentParent = document.getElementById("profileCityVal").parentElement;
                permanentParent.innerHTML = `
                    <input type="text" id="editCity" value="${escapeHTML(student.city || "")}" required style="border: 1px solid var(--primary); width: calc(33% - 8px); display: inline-block; margin-right: 4px;" placeholder="City">
                    <input type="text" id="editState" value="${escapeHTML(student.state || "")}" required style="border: 1px solid var(--primary); width: calc(33% - 8px); display: inline-block; margin-right: 4px;" placeholder="State">
                    <input type="text" id="editCountry" value="${escapeHTML(student.country || "India")}" required style="border: 1px solid var(--primary); width: calc(33% - 8px); display: inline-block;" placeholder="Country">
                `;
                document.getElementById("profilePostalCodeVal").innerHTML =
                    `<input type="text" id="editPostalCode" value="${escapeHTML(student.postalCode || "")}" required style="border: 1px solid var(--primary);" placeholder="Postal Code">`;

                // Parents inputs
                document.getElementById("profileFatherNameVal").innerHTML =
                    `<input type="text" id="editFatherName" value="${escapeHTML(student.fatherName || "")}" required style="border:1px solid var(--primary);">`;
                document.getElementById("profileMotherNameVal").innerHTML =
                    `<input type="text" id="editMotherName" value="${escapeHTML(student.motherName || "")}" required style="border:1px solid var(--primary);">`;
                document.getElementById("profileGuardianNameVal").innerHTML =
                    `<input type="text" id="editGuardianName" value="${escapeHTML(student.guardianName || "")}">`;
                document.getElementById("profileGuardianRelationshipVal").innerHTML =
                    `<input type="text" id="editGuardianRelationship" value="${escapeHTML(student.guardianRelationship || "")}">`;
                document.getElementById("profileParentOccupationVal").innerHTML =
                    `<input type="text" id="editParentOccupation" value="${escapeHTML(student.parentOccupation || "")}">`;
                document.getElementById("profileParentEmailVal").innerHTML =
                    `<input type="email" id="editParentEmail" value="${escapeHTML(student.parentEmail || "")}">`;
                document.getElementById("profileParentPhoneVal").innerHTML =
                    `<input type="tel" id="editParentPhone" value="${escapeHTML(student.parentPhone || "")}" required style="border:1px solid var(--primary);" placeholder="10-digit number">`;

                document.getElementById("profileGuardianAddressVal").innerHTML = `
                    <textarea id="editGuardianAddress" style="min-height:50px;">${escapeHTML(student.guardianAddress || "")}</textarea>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-weight:normal; cursor:pointer; font-size:0.8rem; margin-top:4px;">
                        <input type="checkbox" id="sameGuardianAddressCheck" style="width:auto; margin:0;"> Same as Permanent Address
                    </label>
                `;
                document.getElementById("profileAnnualIncomeVal").innerHTML =
                    `<input type="number" id="editAnnualIncome" value="${student.annualIncome || ""}" required style="border:1px solid var(--primary);" placeholder="Annual Income">`;
                document.getElementById("profileEmergencyContactVal").innerHTML =
                    `<input type="text" id="editEmergencyContact" value="${escapeHTML(student.emergencyContact || "")}" required style="border:1px solid var(--primary);" placeholder="Emergency Contact">`;

                // Academic History inputs
                const class10Parent = document.getElementById("profile10SchVal").parentElement;
                class10Parent.innerHTML = `
                    Sch: <input type="text" id="editClass10School" value="${escapeHTML(student.class10School || "")}" required style="border:1px solid var(--primary); display:inline-block; width:130px; margin:2px;"> 
                    Bd: <input type="text" id="editClass10Board" value="${escapeHTML(student.class10Board || "")}" required style="border:1px solid var(--primary); display:inline-block; width:100px; margin:2px;"> 
                    Pct: <input type="number" id="editClass10Percentage" value="${student.class10Percentage || ""}" required step="0.01" style="border:1px solid var(--primary); display:inline-block; width:70px; margin:2px;">%
                `;

                const class12Parent = document.getElementById("profile12SchVal").parentElement;
                class12Parent.innerHTML = `
                    Sch: <input type="text" id="editClass12School" value="${escapeHTML(student.class12School || "")}" required style="border:1px solid var(--primary); display:inline-block; width:130px; margin:2px;"> 
                    Bd: <input type="text" id="editClass12Board" value="${escapeHTML(student.class12Board || "")}" required style="border:1px solid var(--primary); display:inline-block; width:100px; margin:2px;"> 
                    Pct: <input type="number" id="editClass12Percentage" value="${student.class12Percentage || ""}" required step="0.01" style="border:1px solid var(--primary); display:inline-block; width:70px; margin:2px;">%
                `;

                const gradParent = document.getElementById("profilePrevDegreeVal").parentElement;
                gradParent.innerHTML = `
                    Deg: <input type="text" id="editPrevDegree" value="${escapeHTML(student.previousDegree || "")}" style="display:inline-block; width:120px; margin:2px;"> 
                    Col: <input type="text" id="editPrevCollege" value="${escapeHTML(student.previousCollege || "")}" style="display:inline-block; width:150px; margin:2px;">
                `;



                // University details
                document.getElementById("profileDepartmentVal").innerHTML =
                    `<input type="text" id="editDepartment" value="${escapeHTML(student.department || "")}" required style="border:1px solid var(--primary);">`;
                document.getElementById("profileBranchVal").innerHTML =
                    `<input type="text" id="editBranch" value="${escapeHTML(student.branch || "")}" required style="border:1px solid var(--primary);">`;
                
                const progOptions = ["UG", "PG", "PhD", "Diploma"];
                let progSelect = `<select id="editProgram" required style="border:1px solid var(--primary);">`;
                progOptions.forEach(p => {
                    progSelect += `<option value="${p}" ${student.program === p ? "selected" : ""}>${p}</option>`;
                });
                progSelect += `</select>`;
                document.getElementById("profileProgramVal").innerHTML = progSelect;
                document.getElementById("profileSpecializationVal").innerHTML =
                    `<input type="text" id="editSpecialization" value="${escapeHTML(student.specialization || "")}">`;

                const academicYearParent = document.getElementById("profileAcademicYearVal").parentElement;
                academicYearParent.innerHTML = `
                    Year: <input type="text" id="editAcademicYear" value="${escapeHTML(student.academicYear || "")}" required style="border:1px solid var(--primary); display:inline-block; width:90px; margin-right:6px;"> 
                    Batch: <input type="text" id="editBatch" value="${escapeHTML(student.batch || "")}" required style="border:1px solid var(--primary); display:inline-block; width:90px;">
                `;



                // Medical inputs
                const allergiesParent = document.getElementById("profileAllergiesVal").parentElement;
                allergiesParent.innerHTML = `
                    Allergy: <input type="text" id="editAllergies" value="${escapeHTML(student.allergies || "")}" style="display:inline-block; width:150px; margin-bottom:4px;"><br>
                    Cond: <input type="text" id="editMedicalConditions" value="${escapeHTML(student.medicalConditions || "")}" style="display:inline-block; width:150px;">
                `;
                document.getElementById("profileRegularMedicationsVal").innerHTML =
                    `<input type="text" id="editRegularMedications" value="${escapeHTML(student.regularMedications || "")}">`;
                document.getElementById("profileEmergencyMedicalContactVal").innerHTML =
                    `<input type="text" id="editEmergencyMedicalContact" value="${escapeHTML(student.emergencyMedicalContact || "")}" required style="border:1px solid var(--primary);">`;

                // Section dropdown list select
                let sectionSelectHtml = `<select id="editSection" required style="border:1px solid var(--primary);">`;
                sections.forEach(sec => {
                    const c = courses.find(crs => crs.id === sec.courseId);
                    const courseName = c ? c.name : "Unknown Course";
                    const isSelected = sec.id === student.sectionId ? "selected" : "";
                    sectionSelectHtml += `<option value="${sec.id}" ${isSelected}>${courseName} • Sem ${sec.semester} • Sec ${sec.section}</option>`;
                });
                sectionSelectHtml += `</select>`;
                document.getElementById("profileSectionVal").innerHTML = sectionSelectHtml;

                // Show phototool controls
                const pControls = document.getElementById("profilePhotoControls");
                if (pControls) pControls.style.display = "flex";
                const pUrl = document.getElementById("editPhotoUrl");
                if (pUrl) pUrl.value = student.profileImage || "";

                // Address Sync Listeners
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

                editButton.textContent = "Save Changes";
                editing = true;
                return;
            }

            // Save actions: extract values
            const newName = document.getElementById("editName").value.trim();
            const newPreferredName = document.getElementById("editPreferredName").value.trim();
            const newGender = document.getElementById("editGender").value;
            const newDob = document.getElementById("editDob").value;
            const newPlaceOfBirth = document.getElementById("editPlaceOfBirth").value.trim();
            const newNationality = document.getElementById("editNationality").value.trim();
            const newReligion = document.getElementById("editReligion").value.trim();
            const newCategory = document.getElementById("editCategory").value;
            const newCaste = document.getElementById("editCaste").value.trim();
            const newDisabilityStatus = document.getElementById("editDisabilityStatus").value;
            const newMaritalStatus = document.getElementById("editMaritalStatus").value;
            const newBloodGroup = document.getElementById("editBloodGroup").value;

            const newAadhaar = "";
            const newPassport = "";
            const newPan = "";
            const newDrivingLicense = "";
            const newVoterId = "";

            const newPhone = document.getElementById("editPhone").value.trim();
            const newAlternatePhone = document.getElementById("editAlternatePhone").value.trim();
            const newPersonalEmail = document.getElementById("editPersonalEmail").value.trim();
            const newPermanentAddress = document.getElementById("editPermanentAddress").value.trim();
            const newCorrespondenceAddress = document.getElementById("editCorrespondenceAddress").value.trim();
            const newCity = document.getElementById("editCity").value.trim();
            const newState = document.getElementById("editState").value.trim();
            const newCountry = document.getElementById("editCountry").value.trim();
            const newPostalCode = document.getElementById("editPostalCode").value.trim();

            const newFatherName = document.getElementById("editFatherName").value.trim();
            const newMotherName = document.getElementById("editMotherName").value.trim();
            const newGuardianName = document.getElementById("editGuardianName").value.trim();
            const newGuardianRelationship = document.getElementById("editGuardianRelationship").value.trim();
            const newParentOccupation = document.getElementById("editParentOccupation").value.trim();
            const newParentEmail = document.getElementById("editParentEmail").value.trim();
            const newParentPhone = document.getElementById("editParentPhone").value.trim();
            const newGuardianAddress = document.getElementById("editGuardianAddress").value.trim();
            const newAnnualIncome = document.getElementById("editAnnualIncome").value;
            const newEmergencyContact = document.getElementById("editEmergencyContact").value.trim();

            const newClass10School = document.getElementById("editClass10School").value.trim();
            const newClass10Board = document.getElementById("editClass10Board").value.trim();
            const newClass10Percentage = parseFloat(document.getElementById("editClass10Percentage").value) || 0;
            const newClass12School = document.getElementById("editClass12School").value.trim();
            const newClass12Board = document.getElementById("editClass12Board").value.trim();
            const newClass12Percentage = parseFloat(document.getElementById("editClass12Percentage").value) || 0;
            const newPrevDegree = document.getElementById("editPrevDegree").value.trim();
            const newPrevCollege = document.getElementById("editPrevCollege").value.trim();
            const newEntranceExam = "";
            const newEntranceRank = 0;
            const newEntranceScore = 0;
            const newAdmissionCategory = "Regular";

            const newDepartment = document.getElementById("editDepartment").value.trim();
            const newBranch = document.getElementById("editBranch").value.trim();
            const newProgram = document.getElementById("editProgram").value;
            const newSpecialization = document.getElementById("editSpecialization").value.trim();
            const newAcademicYear = document.getElementById("editAcademicYear").value.trim();
            const newBatch = document.getElementById("editBatch").value.trim();
            const newSectionId = document.getElementById("editSection").value;

            const newHostelRequired = "No";
            const newHostelName = "";
            const newRoomNumber = "";
            const newMessPreference = "Vegetarian";
            const newBusRequired = "No";
            const newPickupPoint = "";
            const newRouteNumber = "";
            const newFeeCategory = "Regular";
            const newScholarship = "";
            const newSponsorDetails = "";

            const newAllergies = document.getElementById("editAllergies").value.trim();
            const newMedicalConditions = document.getElementById("editMedicalConditions").value.trim();
            const newRegularMedications = document.getElementById("editRegularMedications").value.trim();
            const newEmergencyMedicalContact = document.getElementById("editEmergencyMedicalContact").value.trim();

            let newPhotoUrl = document.getElementById("editPhotoUrl") ? document.getElementById("editPhotoUrl").value.trim() : (student.profileImage || "");

            // Perform checks
            if (newName.length < 3) {
                alert("Name must be at least 3 characters long.");
                return;
            }

            const phonePattern = /^\d{10}$/;
            if (!phonePattern.test(newPhone)) {
                alert("Student Mobile Number must be exactly 10 digits.");
                return;
            }
            if (newAlternatePhone !== "" && !phonePattern.test(newAlternatePhone)) {
                alert("Alternate Mobile Number must be exactly 10 digits.");
                return;
            }
            if (newParentPhone !== "" && !phonePattern.test(newParentPhone)) {
                alert("Parent Phone Number must be exactly 10 digits.");
                return;
            }

            // Image uploads
            if (fileInput && fileInput.files && fileInput.files.length > 0) {
                try {
                    const originalBtnText = uploadBtn.textContent;
                    uploadBtn.textContent = "Uploading Photo...";
                    uploadBtn.disabled = true;
                    newPhotoUrl = await uploadProfilePhoto(fileInput.files[0]);
                    fileInput.value = "";
                } catch (err) {
                    alert("Image upload failed: " + err.message);
                    return;
                } finally {
                    uploadBtn.textContent = "Upload Photo";
                    uploadBtn.disabled = false;
                }
            }

            // Assign variables back
            student.name = newName;
            student.preferredName = newPreferredName;
            student.gender = newGender;
            student.dob = newDob;
            student.placeOfBirth = newPlaceOfBirth;
            student.nationality = newNationality;
            student.religion = newReligion;
            student.category = newCategory;
            student.caste = newCaste;
            student.disabilityStatus = newDisabilityStatus;
            student.maritalStatus = newMaritalStatus;
            student.bloodGroup = newBloodGroup;

            student.aadhaarNumber = newAadhaar;
            student.passportNumber = newPassport;
            student.panNumber = newPan;
            student.drivingLicense = newDrivingLicense;
            student.voterId = newVoterId;

            student.phone = newPhone;
            student.alternatePhone = newAlternatePhone;
            student.personalEmail = newPersonalEmail;
            student.permanentAddress = newPermanentAddress;
            student.correspondenceAddress = newCorrespondenceAddress;
            student.city = newCity;
            student.state = newState;
            student.country = newCountry;
            student.postalCode = newPostalCode;

            student.fatherName = newFatherName;
            student.motherName = newMotherName;
            student.guardianName = newGuardianName;
            student.guardianRelationship = newGuardianRelationship;
            student.parentOccupation = newParentOccupation;
            student.parentEmail = newParentEmail;
            student.parentPhone = newParentPhone;
            student.guardianAddress = newGuardianAddress;
            student.annualIncome = newAnnualIncome;
            student.emergencyContact = newEmergencyContact;

            student.class10School = newClass10School;
            student.class10Board = newClass10Board;
            student.class10Percentage = newClass10Percentage;
            student.class12School = newClass12School;
            student.class12Board = newClass12Board;
            student.class12Percentage = newClass12Percentage;
            student.previousDegree = newPrevDegree;
            student.previousCollege = newPrevCollege;
            student.entranceExam = newEntranceExam;
            student.entranceRank = newEntranceRank;
            student.entranceScore = newEntranceScore;
            student.admissionCategory = newAdmissionCategory;

            student.department = newDepartment;
            student.branch = newBranch;
            student.program = newProgram;
            student.specialization = newSpecialization;
            student.academicYear = newAcademicYear;
            student.batch = newBatch;
            student.sectionId = newSectionId;

            student.hostelRequired = newHostelRequired;
            student.hostelName = newHostelName;
            student.roomNumber = newRoomNumber;
            student.messPreference = newMessPreference;

            student.busRequired = newBusRequired;
            student.pickupPoint = newPickupPoint;
            student.routeNumber = newRouteNumber;

            student.feeCategory = newFeeCategory;
            student.scholarship = newScholarship;
            student.sponsorDetails = newSponsorDetails;

            student.allergies = newAllergies;
            student.medicalConditions = newMedicalConditions;
            student.regularMedications = newRegularMedications;
            student.emergencyMedicalContact = newEmergencyMedicalContact;

            student.profileImage = newPhotoUrl;
            student.lastUpdated = Date.now();

            // Commit updates to Firestore database
            await updateDoc(doc(db, "students", student.firestoreId), {
                name: student.name,
                preferredName: student.preferredName,
                gender: student.gender,
                dob: student.dob,
                placeOfBirth: student.placeOfBirth,
                nationality: student.nationality,
                religion: student.religion,
                category: student.category,
                caste: student.caste,
                disabilityStatus: student.disabilityStatus,
                maritalStatus: student.maritalStatus,
                bloodGroup: student.bloodGroup,

                aadhaarNumber: student.aadhaarNumber,
                passportNumber: student.passportNumber,
                panNumber: student.panNumber,
                drivingLicense: student.drivingLicense,
                voterId: student.voterId,

                phone: student.phone,
                alternatePhone: student.alternatePhone,
                personalEmail: student.personalEmail,
                permanentAddress: student.permanentAddress,
                correspondenceAddress: student.correspondenceAddress,
                city: student.city,
                state: student.state,
                country: student.country,
                postalCode: student.postalCode,

                fatherName: student.fatherName,
                motherName: student.motherName,
                guardianName: student.guardianName,
                guardianRelationship: student.guardianRelationship,
                parentOccupation: student.parentOccupation,
                parentEmail: student.parentEmail,
                parentPhone: student.parentPhone,
                guardianAddress: student.guardianAddress,
                annualIncome: student.annualIncome,
                emergencyContact: student.emergencyContact,

                class10School: student.class10School,
                class10Board: student.class10Board,
                class10Percentage: student.class10Percentage,
                class12School: student.class12School,
                class12Board: student.class12Board,
                class12Percentage: student.class12Percentage,
                previousDegree: student.previousDegree,
                previousCollege: student.previousCollege,
                entranceExam: student.entranceExam,
                entranceRank: student.entranceRank,
                entranceScore: student.entranceScore,
                admissionCategory: student.admissionCategory,

                department: student.department,
                branch: student.branch,
                program: student.program,
                specialization: student.specialization,
                academicYear: student.academicYear,
                batch: student.batch,
                sectionId: student.sectionId,

                hostelRequired: student.hostelRequired,
                hostelName: student.hostelName,
                roomNumber: student.roomNumber,
                messPreference: student.messPreference,

                busRequired: student.busRequired,
                pickupPoint: student.pickupPoint,
                routeNumber: student.routeNumber,

                feeCategory: student.feeCategory,
                scholarship: student.scholarship,
                sponsorDetails: student.sponsorDetails,

                allergies: student.allergies,
                medicalConditions: student.medicalConditions,
                regularMedications: student.regularMedications,
                emergencyMedicalContact: student.emergencyMedicalContact,

                profileImage: student.profileImage,
                lastUpdated: student.lastUpdated
            });

            // Update local storage session
            localStorage.setItem("loggedInStudent", JSON.stringify(student));

            // Reload page
            window.location.reload();
        });
    })();
}
