// ─── auth.js ───────────────────────────────────────────────────────────────
// Login (login.html), registration (register.html), logout, and the
// per-page auth guards that redirect unauthenticated visitors back to login.

import { populateSectionDropdown } from "./sections.js";

import {
    auth,
    db,
    collection,
    addDoc,
    getDocs,
    query,
    where,
    limit,
    doc,
    setDoc,
    getDoc,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "./firebase.js";
import { students, loadStudents } from "./students.js";

// ─── Auth Guards ─────────────────────────────────────────────────────────────
(async function checkAuthGuards() {

    const page =
        window.location.pathname
        .split("/")
        .pop();

    const pagePermissions = {
        "admin-dashboard.html": ["admin"],
        "course-management.html": ["admin"],
        "section-management.html": ["admin"],
        "subject-management.html": ["admin"],
        "teacher-management.html": ["admin"],
        "teacher-assignment.html": ["admin"],
        
        "teacher-dashboard.html": ["teacher"],
        "teacher-chat.html": ["teacher"],
        "teacher-select-assignment.html": ["teacher"],
        
        "student-dashboard.html": ["student"],
        "student-profile.html": ["student"],
        "student-chat.html": ["student"],
        "student-messages.html": ["student"],
        
        "student-list.html": ["admin", "teacher"]
    };

    onAuthStateChanged(auth, async (user) => {

        if (!user) {
            if (
                page !== "login.html" &&
                page !== "register.html" &&
                page !== "teacher-register.html" &&
                page !== "index.html" &&
                page !== ""
            ) {
                window.location.href = "login.html";
            }
            return;
        }

        // Wrap in try/catch to prevent uncaught promise rejections when
        // Firestore is temporarily offline (e.g. on first page load).
        let roleDoc;
        try {
            roleDoc = await getDoc(doc(db, "users", user.uid));
        } catch (err) {
            // Firestore offline — silently wait for the next auth state change
            // which will retry automatically once the connection is restored.
            console.warn("Auth guard: Firestore offline, will retry on reconnect.", err.message);
            return;
        }

        if (!roleDoc.exists()) {
            await signOut(auth);
            window.location.href = "login.html";
            return;
        }

        const role =
            roleDoc.data().role;

        localStorage.setItem("userRole", role);

        if (role === "teacher" && !localStorage.getItem("loggedInTeacher")) {
            const q = query(
                collection(db, "teachers"),
                where("uid", "==", user.uid),
                limit(1)
            );
            const snapshot = await getDocs(q);
            if (!snapshot.empty) {
                const teacherObj = {
                    firestoreId: snapshot.docs[0].id,
                    ...snapshot.docs[0].data()
                };
                localStorage.setItem("loggedInTeacher", JSON.stringify(teacherObj));
            }
        }

        if (role === "student" && !localStorage.getItem("loggedInStudent")) {
            const q = query(
                collection(db, "students"),
                where("uid", "==", user.uid),
                limit(1)
            );
            const snapshot = await getDocs(q);
            if (!snapshot.empty) {
                const studentObj = {
                    firestoreId: snapshot.docs[0].id,
                    ...snapshot.docs[0].data()
                };
                localStorage.setItem("loggedInStudent", JSON.stringify(studentObj));
                localStorage.setItem("loggedInUid", user.uid);
            }
        }

        if (
            page === "login.html" ||
            page === "index.html" ||
            page === ""
        ) {
            // Automatic redirect to dashboard from login/index page has been disabled
            // per user request so that they can see and use the login page even if
            // a session is already active.
            return;
        }

        if (pagePermissions[page]) {
            const allowedRoles = pagePermissions[page];
            if (!allowedRoles.includes(role)) {
                if (role === "admin") {
                    window.location.href = "admin-dashboard.html";
                } else if (role === "teacher") {
                    const stored = localStorage.getItem("currentTeachingAssignment");
                    if (stored) {
                        window.location.href = "teacher-dashboard.html";
                    } else {
                        window.location.href = "teacher-select-assignment.html";
                    }
                } else {
                    window.location.href = "student-dashboard.html";
                }
            }
        }

    });

})();

// ─── Registration (register.html) ────────────────────────────────────────────
const registerForm = document.getElementById("registerForm");
if (registerForm) {
    populateSectionDropdown("studentSection");

    async function uploadDocumentFile(file, folder) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", "assignment_uploads");
        formData.append("folder", folder);

        const response = await fetch(
            `https://api.cloudinary.com/v1_1/n8h1vizb/auto/upload`,
            {
                method: "POST",
                body: formData
            }
        );
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error?.message || "File upload failed.");
        }
        return data.secure_url;
    }

    registerForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        await loadStudents();

        const name = document.getElementById("name").value.trim();
        const username = document.getElementById("studentUsername").value.trim();
        const password = document.getElementById("studentPassword").value;
        const email = document.getElementById("email").value.trim();
        const sectionId = document.getElementById("studentSection").value;

        // Case-insensitive username uniqueness validation
        if (students.some(s => s.username.toLowerCase() === username.toLowerCase())) {
            alert("Username already exists!");
            return;
        }

        // Validate exactly 10-digits for phone numbers
        const phone = document.getElementById("phone").value.trim();
        const alternatePhone = document.getElementById("alternatePhone").value.trim();
        const parentPhone = document.getElementById("parentPhone").value.trim();
        const phoneRegex = /^\d{10}$/;

        if (!phoneRegex.test(phone)) {
            alert("Mobile Number must be exactly 10 digits.");
            return;
        }
        if (alternatePhone && !phoneRegex.test(alternatePhone)) {
            alert("Alternate Mobile Number must be exactly 10 digits.");
            return;
        }
        if (!phoneRegex.test(parentPhone)) {
            alert("Parent Phone Number must be exactly 10 digits.");
            return;
        }

        const submitBtn = document.getElementById("submitBtn");
        try {
            submitBtn.value = "Registering Student Roster...";
            submitBtn.disabled = true;

            const docUrls = {
                profileImage: "",
                signatureImage: "",
                docAadhaar: "",
                docPAN: "",
                docPassport: "",
                docClass10: "",
                docClass12: "",
                docMigration: "",
                docTransfer: "",
                docCharacter: "",
                docIncome: "",
                docCaste: "",
                docDisability: "",
                docDomicile: "",
                docMedical: ""
            };

            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const uid = userCredential.user.uid;

            await setDoc(doc(db, "users", uid), {
                role: "student",
            });

            // Compute student ID
            let maxIdNum = 0;
            students.forEach(s => {
                if (s.id && s.id.startsWith("STU")) {
                    const num = parseInt(s.id.replace("STU", ""), 10);
                    if (!isNaN(num) && num > maxIdNum) {
                        maxIdNum = num;
                    }
                }
            });
            const assignedId = "STU" + String(maxIdNum + 1).padStart(4, "0");

            let ipAddress = "127.0.0.1";
            try {
                const ipRes = await fetch("https://api.ipify.org?format=json").then(r => r.json());
                ipAddress = ipRes.ip || "127.0.0.1";
            } catch (e) {
                console.warn("Could not fetch IP:", e);
            }

            const studentObj = {
                id: assignedId,
                uid: uid,
                name,
                username,
                email,
                sectionId,
                phone,
                alternatePhone,
                personalEmail: document.getElementById("personalEmail").value.trim(),

                // Personal Info
                preferredName: document.getElementById("preferredName").value.trim(),
                gender: document.getElementById("gender").value,
                dob: document.getElementById("dob").value,
                placeOfBirth: document.getElementById("placeOfBirth").value.trim(),
                nationality: document.getElementById("nationality").value.trim(),
                religion: document.getElementById("religion").value.trim(),
                category: document.getElementById("category").value,
                caste: document.getElementById("caste").value.trim(),
                disabilityStatus: document.getElementById("disabilityStatus").value,
                maritalStatus: document.getElementById("maritalStatus").value,
                bloodGroup: document.getElementById("bloodGroup").value,

                // Identity info (dropped)
                aadhaarNumber: "",
                passportNumber: "",
                panNumber: "",
                drivingLicense: "",
                voterId: "",

                // Addresses
                permanentAddress: document.getElementById("permanentAddress").value.trim(),
                correspondenceAddress: document.getElementById("correspondenceAddress").value.trim(),
                city: document.getElementById("city").value.trim(),
                state: document.getElementById("state").value.trim(),
                country: document.getElementById("country").value.trim(),
                postalCode: document.getElementById("postalCode").value.trim(),

                // Guardian Info
                fatherName: document.getElementById("fatherName").value.trim(),
                motherName: document.getElementById("motherName").value.trim(),
                guardianName: document.getElementById("guardianName").value.trim(),
                guardianRelationship: document.getElementById("guardianRelationship").value.trim(),
                parentOccupation: document.getElementById("parentOccupation").value.trim(),
                parentEmail: document.getElementById("parentEmail").value.trim(),
                parentPhone,
                guardianAddress: document.getElementById("guardianAddress").value.trim(),
                annualIncome: document.getElementById("annualIncome").value,
                emergencyContact: document.getElementById("emergencyContact").value.trim(),

                // Academic History
                class10School: document.getElementById("class10School").value.trim(),
                class10Board: document.getElementById("class10Board").value.trim(),
                class10Percentage: parseFloat(document.getElementById("class10Percentage").value) || 0,
                class12School: document.getElementById("class12School").value.trim(),
                class12Board: document.getElementById("class12Board").value.trim(),
                class12Percentage: parseFloat(document.getElementById("class12Percentage").value) || 0,
                previousDegree: document.getElementById("previousDegree").value.trim(),
                previousCollege: document.getElementById("previousCollege").value.trim(),
                entranceExam: "",
                entranceRank: 0,
                entranceScore: 0,
                admissionCategory: "Regular",

                // University details
                department: document.getElementById("department").value.trim(),
                branch: document.getElementById("branch").value.trim(),
                program: document.getElementById("program").value,
                specialization: document.getElementById("specialization").value.trim(),
                academicYear: document.getElementById("academicYear").value.trim(),
                batch: document.getElementById("batch").value.trim(),

                // Hostel & Transport (dropped)
                hostelRequired: "No",
                hostelName: "",
                roomNumber: "",
                messPreference: "Vegetarian",
                busRequired: "No",
                pickupPoint: "",
                routeNumber: "",

                // Financial details (dropped)
                feeCategory: "Regular",
                scholarship: "",
                loanDetails: "",
                sponsorDetails: "",

                // Medical Info
                allergies: document.getElementById("allergies").value.trim(),
                medicalConditions: document.getElementById("medicalConditions").value.trim(),
                regularMedications: document.getElementById("medications").value.trim(),
                emergencyMedicalContact: document.getElementById("emergencyMedicalContact").value.trim(),

                // Documents upload details
                ...docUrls,

                // Academic Tracking
                attendancePercentage: "100%",
                internalMarks: "N/A",
                assignmentSubmissions: "0",
                examRegistrations: "Pending",
                results: "N/A",
                sgpa: "0.00",
                cgpa: "0.00",
                creditsEarned: "0",

                // System info
                registrationTimestamp: Date.now(),
                lastLogin: Date.now(),
                registrationIp: ipAddress,
                registrationDevice: navigator.userAgent,
                accountStatus: "Active",
                verificationStatus: "Verified",
                auditLogs: `Account created at ${new Date().toLocaleString()}`,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };

            await addDoc(collection(db, "students"), studentObj);

            alert("Registration successful!");
            window.location.href = "login.html";

        } catch (error) {
            alert(error.message);
        } finally {
            submitBtn.value = "Register & Submit Admission";
            submitBtn.disabled = false;
        }
    });
}

// ─── Teacher Registration (teacher-register.html) ───────────────────────────

const teacherRegisterForm = document.getElementById("teacherRegisterForm");

if (teacherRegisterForm) {

    teacherRegisterForm.addEventListener("submit", async function (e) {

        e.preventDefault();

        const name = document.getElementById("teacherName").value.trim();
        const username = document.getElementById("teacherUsername").value.trim();
        const email = document.getElementById("teacherEmail").value.trim();
        const password = document.getElementById("teacherPassword").value;
        const teacherKey = document.getElementById("teacherKey").value.trim();
        const SECRET_KEY = "EDUSYNC2026_172536a8";

        if (teacherKey !== SECRET_KEY) {
            alert("Invalid teacher key!");
            return;
        }

        await loadStudents();

        // Case-insensitive username uniqueness validation
        if (students.some(s => s.username.toLowerCase() === username.toLowerCase())) {
            alert("Username already exists!");
            return;
        }

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const uid = userCredential.user.uid;
            await setDoc(doc(db, "users", uid), {
                role: "teacher"
            });

            const teacherSnapshot = await getDocs(
                collection(db, "teachers")
            );

            let maxTeacherNumber = 0;

            teacherSnapshot.forEach(doc => {

                const data = doc.data();

                if (data.id && data.id.startsWith("TCH")) {

                    const number = parseInt(
                        data.id.replace("TCH", ""),
                        10
                    );

                    if (!isNaN(number) && number > maxTeacherNumber) {
                        maxTeacherNumber = number;
                    }

                }

            });

            const teacherId =
                "TCH" +
                String(maxTeacherNumber + 1).padStart(4, "0");
            const teacher = {
                id: teacherId,
                uid,
                name,
                username,
                email,
                createdAt: Date.now(),
                lastUpdated: Date.now()
            };

            await addDoc(
                collection(db, "teachers"),
                teacher
            );

            alert("Teacher registration successful!");

            window.location.href = "login.html";
        } catch (error) {
            alert(error.message);
        }
    });
}

// ─── Login (login.html) ───────────────────────────────────────────────────────
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;

        try {

            // Step 1: Authenticate with Firebase
            const userCredential = await signInWithEmailAndPassword(
                auth,
                username,
                password
            );

            const uid = userCredential.user.uid;

            // Step 2: Read user's role
            const roleSnapshot = await getDoc(doc(db, "users", uid));

            if (!roleSnapshot.exists()) {
                alert("No role assigned to this account.");
                await signOut(auth);
                return;
            }

            const role = roleSnapshot.data().role;

            // Step 3: Admin login
            if (role === "admin") {
                localStorage.removeItem("loggedInStudent");
                localStorage.removeItem("loggedInUid");

                window.location.href = "admin-dashboard.html";
                return;
            }

            // Step 4: Teacher login
            if (role === "teacher") {

                localStorage.removeItem("loggedInStudent");
                localStorage.removeItem("loggedInUid");

                const teacherQuery = query(
                    collection(db, "teachers"),
                    where("uid", "==", uid),
                    limit(1)
                );

                const teacherSnapshot = await getDocs(teacherQuery);

                if (teacherSnapshot.empty) {

                    alert("Teacher profile not found.");

                    await signOut(auth);

                    return;

                }

                const teacher = {

                    firestoreId: teacherSnapshot.docs[0].id,

                    ...teacherSnapshot.docs[0].data()

                };

                localStorage.setItem(
                    "loggedInTeacher",
                    JSON.stringify(teacher)
                );

                window.location.href =
                    "teacher-select-assignment.html";

                return;

            }

            // Step 5: Fetch only this student's profile
            const q = query(
                collection(db, "students"),
                where("uid", "==", uid),
                limit(1)
            );

            const snapshot = await getDocs(q);

            if (snapshot.empty) {
                alert("Student profile not found.");
                return;
            }

            const student = {
                firestoreId: snapshot.docs[0].id,
                ...snapshot.docs[0].data()
            };

            // Update login history
            student.lastLogin = Date.now();
            student.registrationDevice = navigator.userAgent;
            if (!student.auditLogs) student.auditLogs = "";
            student.auditLogs += `\nLogged in at ${new Date().toLocaleString()}`;

            try {
                await updateDoc(doc(db, "students", student.firestoreId), {
                    lastLogin: student.lastLogin,
                    registrationDevice: student.registrationDevice,
                    auditLogs: student.auditLogs
                });
            } catch (err) {
                console.error("Failed to update student login details:", err);
            }

            localStorage.setItem("loggedInUid", uid);
            localStorage.setItem(
                "loggedInStudent",
                JSON.stringify(student)
            );

            window.location.href = "student-dashboard.html";

        } catch (error) {
            console.error("Login Error:", error);
            // Provide a user-friendly message for connectivity errors
            if (
                error.code === "unavailable" ||
                error.message?.toLowerCase().includes("offline") ||
                error.message?.toLowerCase().includes("client is offline")
            ) {
                const retry = confirm(
                    "Could not connect to the server.\n\n" +
                    "Please check your internet connection and try again.\n\n" +
                    "Click OK to retry."
                );
                if (retry) {
                    window.location.reload();
                }
            } else {
                alert(error.message);
            }
        }
    });
}

// ─── Logout ───────────────────────────────────────────────────────────────────
function logout() {
    localStorage.removeItem("userRole");
    localStorage.removeItem("loggedInStudent");
    localStorage.removeItem("loggedInTeacher");
    localStorage.removeItem("loggedInUid");
    localStorage.removeItem("currentTeachingAssignment");
    signOut(auth);
    window.location.href = "login.html";
}

function goBack() {
    const role = localStorage.getItem("userRole");
    if (role === "admin") {
        window.location.href = "admin-dashboard.html";
    } else if (role === "teacher") {
        window.location.href = "teacher-dashboard.html";
    } else {
        window.location.href = "student-dashboard.html";
    }
}

// ─── Expose for inline onclick="" ─────────────────────────────────────
window.logout = logout;
window.goBack = goBack;
