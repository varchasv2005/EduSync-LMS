// ─── teacherProfile.js ───────────────────────────────────────────────────────
// Teacher profile logic: view and edit ERP faculty details (designation, department, publications).

import { db, collection, getDocs, doc, updateDoc, query, where, limit } from "./firebase.js";
import { escapeHTML } from "./utils.js";

const container = document.getElementById("teacherProfileContainer");
if (container) {
    (async () => {
        const uid = localStorage.getItem("loggedInUid") || (JSON.parse(localStorage.getItem("loggedInTeacher"))?.uid);
        if (!uid) {
            alert("No active session found.");
            window.location.href = "login.html";
            return;
        }

        const q = query(
            collection(db, "teachers"),
            where("uid", "==", uid),
            limit(1)
        );
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            alert("Teacher details not found in database.");
            window.location.href = "login.html";
            return;
        }

        const teacher = {
            firestoreId: snapshot.docs[0].id,
            ...snapshot.docs[0].data()
        };

        // Custom Cloudinary image upload
        async function uploadTeacherPhoto(file) {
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

        function renderTeacher(tData) {
            const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(tData.name)}`;
            document.getElementById("teacherAvatarImg").src = tData.profileImage || fallbackAvatar;
            document.getElementById("teacherNameHeader").textContent = tData.name;
            document.getElementById("teacherIdHeader").textContent = `Faculty ID: ${tData.id}`;

            document.getElementById("teacherNameVal").textContent = tData.name;
            document.getElementById("teacherDesignationVal").textContent = tData.designation || "Assistant Professor";
            document.getElementById("teacherDepartmentVal").textContent = tData.department || "General Engineering";
            document.getElementById("teacherQualificationsVal").textContent = tData.qualifications || "Not specified";
            document.getElementById("teacherExperienceVal").textContent = tData.experience || "Not specified";
            document.getElementById("teacherOfficeHoursVal").textContent = tData.officeHours || "Not specified";

            document.getElementById("teacherUsernameVal").textContent = tData.username;
            document.getElementById("teacherEmailVal").textContent = tData.email;
            document.getElementById("teacherResearchVal").textContent = tData.research || "Not specified";
            document.getElementById("teacherPublicationsVal").textContent = tData.publications || "No publications cataloged.";

            document.getElementById("teacherCreatedVal").textContent = tData.createdAt ? new Date(tData.createdAt).toLocaleDateString() : "-";
            document.getElementById("teacherUpdatedVal").textContent = tData.lastUpdated ? new Date(tData.lastUpdated).toLocaleDateString() : "-";
        }

        renderTeacher(teacher);

        const editBtn = document.getElementById("editTeacherProfileButton");
        const uploadBtn = document.getElementById("uploadTeacherPhotoButton");
        const fileInput = document.getElementById("editTeacherPhotoFile");
        const imgPreview = document.getElementById("teacherAvatarImg");
        const urlInput = document.getElementById("editTeacherPhotoUrl");
        let editing = false;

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
                    const fallbackAvatar = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(teacher.name)}`;
                    imgPreview.src = teacher.profileImage || fallbackAvatar;
                }
            });
        }

        editBtn.addEventListener("click", async () => {
            if (!editing) {
                // Switch to edit forms
                document.getElementById("teacherNameVal").innerHTML =
                    `<input type="text" id="editTeacherName" value="${escapeHTML(teacher.name)}" required minlength="3">`;
                document.getElementById("teacherDesignationVal").innerHTML =
                    `<input type="text" id="editTeacherDesignation" value="${escapeHTML(teacher.designation || "Assistant Professor")}">`;
                document.getElementById("teacherDepartmentVal").innerHTML =
                    `<input type="text" id="editTeacherDepartment" value="${escapeHTML(teacher.department || "General Engineering")}">`;
                document.getElementById("teacherQualificationsVal").innerHTML =
                    `<input type="text" id="editTeacherQualifications" value="${escapeHTML(teacher.qualifications || "")}" placeholder="e.g. Ph.D, M.Tech">`;
                document.getElementById("teacherExperienceVal").innerHTML =
                    `<input type="text" id="editTeacherExperience" value="${escapeHTML(teacher.experience || "")}" placeholder="e.g. 5 Years Academic, 2 Years Industry">`;
                document.getElementById("teacherOfficeHoursVal").innerHTML =
                    `<input type="text" id="editTeacherOfficeHours" value="${escapeHTML(teacher.officeHours || "")}" placeholder="e.g. Mon/Wed 2 PM - 4 PM">`;

                document.getElementById("teacherResearchVal").innerHTML =
                    `<input type="text" id="editTeacherResearch" value="${escapeHTML(teacher.research || "")}" placeholder="Research Domains">`;
                document.getElementById("teacherPublicationsVal").innerHTML =
                    `<textarea id="editTeacherPublications" placeholder="List your papers/journals">${escapeHTML(teacher.publications || "")}</textarea>`;

                const tCtrl = document.getElementById("teacherPhotoControls");
                if (tCtrl) tCtrl.style.display = "flex";
                const tUrl = document.getElementById("editTeacherPhotoUrl");
                if (tUrl) tUrl.value = teacher.profileImage || "";

                editBtn.textContent = "Save Changes";
                editing = true;
                return;
            }

            const newName = document.getElementById("editTeacherName").value.trim();
            const newDesignation = document.getElementById("editTeacherDesignation").value.trim();
            const newDepartment = document.getElementById("editTeacherDepartment").value.trim();
            const newQualifications = document.getElementById("editTeacherQualifications").value.trim();
            const newExperience = document.getElementById("editTeacherExperience").value.trim();
            const newOfficeHours = document.getElementById("editTeacherOfficeHours").value.trim();
            const newResearch = document.getElementById("editTeacherResearch").value.trim();
            const newPublications = document.getElementById("editTeacherPublications").value.trim();
            let newPhotoUrl = document.getElementById("editTeacherPhotoUrl") ? document.getElementById("editTeacherPhotoUrl").value.trim() : (teacher.profileImage || "");

            if (newName.length < 3) {
                alert("Name must be at least 3 characters long.");
                return;
            }

            // Image Upload check
            if (fileInput && fileInput.files && fileInput.files.length > 0) {
                try {
                    uploadBtn.textContent = "Uploading Image...";
                    uploadBtn.disabled = true;
                    newPhotoUrl = await uploadTeacherPhoto(fileInput.files[0]);
                    fileInput.value = "";
                } catch (err) {
                    alert("Image upload failed: " + err.message);
                    return;
                } finally {
                    uploadBtn.textContent = "Upload Photo";
                    uploadBtn.disabled = false;
                }
            }

            // Update local fields
            teacher.name = newName;
            teacher.designation = newDesignation;
            teacher.department = newDepartment;
            teacher.qualifications = newQualifications;
            teacher.experience = newExperience;
            teacher.officeHours = newOfficeHours;
            teacher.research = newResearch;
            teacher.publications = newPublications;
            teacher.profileImage = newPhotoUrl;
            teacher.lastUpdated = Date.now();

            // Update in database
            await updateDoc(doc(db, "teachers", teacher.firestoreId), {
                name: teacher.name,
                designation: teacher.designation,
                department: teacher.department,
                qualifications: teacher.qualifications,
                experience: teacher.experience,
                officeHours: teacher.officeHours,
                research: teacher.research,
                publications: teacher.publications,
                profileImage: teacher.profileImage,
                lastUpdated: teacher.lastUpdated
            });

            // Update local storage session
            localStorage.setItem("loggedInTeacher", JSON.stringify(teacher));

            document.getElementById("teacherPhotoControls").style.display = "none";

            // Re-render
            window.location.reload();
        });
    })();
}
