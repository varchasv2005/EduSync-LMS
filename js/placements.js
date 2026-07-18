// ─── placements.js ──────────────────────────────────────────────────────────
// Placement cell module: manage student resumes, company job lists, applications, and offers.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where, getDoc } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { students, loadStudents } from "./students.js";

export async function getJobsList() {
    const snap = await getDocs(collection(db, "placementJobs"));
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getStudentPortfolio(studentId) {
    const q = query(
        collection(db, "placementPortfolios"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        return { firestoreId: snap.docs[0].id, ...snap.docs[0].data() };
    }
    return null;
}

export async function getStudentApplications(studentId) {
    const q = query(
        collection(db, "placementApplications"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function renderStudentPlacementPage() {
    const panel = document.getElementById("studentPlacementContainer");
    if (!panel) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    const portfolio = await getStudentPortfolio(student.id);
    const jobs = await getJobsList();
    const applications = await getStudentApplications(student.id);

    // Populate portfolio fields
    if (portfolio) {
        const skillsEl = document.getElementById("portSkills");
        const projectsEl = document.getElementById("portProjects");
        const internEl = document.getElementById("portInternships");
        const certEl = document.getElementById("portCertifications");
        const resumeUrlEl = document.getElementById("portResumeUrl");

        if (skillsEl) skillsEl.value = portfolio.skills || "";
        if (projectsEl) projectsEl.value = portfolio.projects || "";
        if (internEl) internEl.value = portfolio.internships || "";
        if (certEl) certEl.value = portfolio.certifications || "";
        if (resumeUrlEl) resumeUrlEl.value = portfolio.resumeUrl || "";
    }

    // Render active jobs
    const jobsBody = document.getElementById("placementJobsBody");
    if (jobsBody) {
        if (jobs.length === 0) {
            jobsBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No job listings currently posted.</td></tr>`;
        } else {
            let html = "";
            jobs.forEach(j => {
                const applied = applications.find(a => a.jobId === j.firestoreId);
                let actionBtn = "";
                const cgpaVal = parseFloat(student.cgpa || "0.0");
                const minCgpa = parseFloat(j.eligibilityCGPA || "0.0");

                if (applied) {
                    let badgeColor = "var(--primary)";
                    if (applied.status === "Offered") badgeColor = "var(--success)";
                    else if (applied.status === "Rejected") badgeColor = "var(--danger)";
                    actionBtn = `<span style="font-weight:600; color:${badgeColor};">${escapeHTML(applied.status)}</span>`;
                } else if (cgpaVal < minCgpa) {
                    actionBtn = `<span style="color:var(--danger); font-size:0.8rem; font-weight:600;">Not Eligible (Min CGPA: ${minCgpa})</span>`;
                } else {
                    actionBtn = `<button type="button" class="btn" onclick="applyToJob('${escapeHTML(j.firestoreId)}', '${escapeHTML(j.title)}', '${escapeHTML(j.company)}')">Apply Now</button>`;
                }

                html += `
                    <tr>
                        <td><strong>${escapeHTML(j.company)}</strong></td>
                        <td>${escapeHTML(j.title)}</td>
                        <td>$${escapeHTML(String(j.salary))}</td>
                        <td>CGPA ≥ ${escapeHTML(String(j.eligibilityCGPA))}</td>
                        <td>${actionBtn}</td>
                    </tr>
                `;
            });
            jobsBody.innerHTML = html;
        }
    }

    // Render applied history
    const appBody = document.getElementById("placementApplicationsBody");
    if (appBody) {
        if (applications.length === 0) {
            appBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">You have not applied to any job postings.</td></tr>`;
        } else {
            let html = "";
            applications.forEach(a => {
                let statusColor = "var(--primary)";
                if (a.status === "Offered") statusColor = "var(--success)";
                else if (a.status === "Rejected") statusColor = "var(--danger)";

                html += `
                    <tr>
                        <td><strong>${escapeHTML(a.companyName)}</strong></td>
                        <td>${escapeHTML(a.jobTitle)}</td>
                        <td style="font-weight:600; color:${statusColor};">${escapeHTML(a.status)}</td>
                        <td>${a.offerLetterUrl ? `<a href="${escapeHTML(a.offerLetterUrl)}" target="_blank">View Offer Letter</a>` : "Pending Selection"}</td>
                    </tr>
                `;
            });
            appBody.innerHTML = html;
        }
    }

    // Submit portfolio edits
    window.submitPortfolioEdits = async function(e) {
        e.preventDefault();
        const skills = document.getElementById("portSkills").value.trim();
        const projects = document.getElementById("portProjects").value.trim();
        const internships = document.getElementById("portInternships").value.trim();
        const certifications = document.getElementById("portCertifications").value.trim();
        const resumeUrl = document.getElementById("portResumeUrl") ? document.getElementById("portResumeUrl").value.trim() : "";

        try {
            const saveBtn = document.getElementById("savePortfolioBtn");
            saveBtn.textContent = "Saving Profile...";
            saveBtn.disabled = true;

            const portfolioData = {
                studentId: student.id,
                skills,
                projects,
                internships,
                certifications,
                resumeUrl,
                lastUpdated: Date.now()
            };

            if (portfolio && portfolio.firestoreId) {
                await updateDoc(doc(db, "placementPortfolios", portfolio.firestoreId), portfolioData);
            } else {
                await addDoc(collection(db, "placementPortfolios"), {
                    ...portfolioData,
                    createdAt: Date.now()
                });
            }

            alert("Placement portfolio updated successfully!");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    window.applyToJob = async function(jobId, jobTitle, companyName) {
        try {
            await addDoc(collection(db, "placementApplications"), {
                jobId,
                jobTitle,
                companyName,
                studentId: student.id,
                studentName: student.name,
                cgpa: student.cgpa || "0.0",
                status: "Applied",
                offerLetterUrl: "",
                createdAt: Date.now()
            });

            alert("Applied successfully!");
            window.location.reload();
        } catch (err) {
            alert("Error applying: " + err.message);
        }
    };

    const form = document.getElementById("portfolioForm");
    if (form) form.addEventListener("submit", submitPortfolioEdits);
}

// Render admin job configuration
export async function renderAdminPlacementsPage() {
    const adminPanel = document.getElementById("adminPlacementsContainer");
    if (!adminPanel) return;

    const jobsListBody = document.getElementById("adminJobsListBody");
    const appsListBody = document.getElementById("adminApplicationsListBody");

    const jobs = await getJobsList();

    // Render active postings
    if (jobsListBody) {
        if (jobs.length === 0) {
            jobsListBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No job listings created.</td></tr>`;
        } else {
            let html = "";
            jobs.forEach(j => {
                html += `
                    <tr>
                        <td><strong>${escapeHTML(j.company)}</strong></td>
                        <td>${escapeHTML(j.title)}</td>
                        <td>$${escapeHTML(String(j.salary))}</td>
                        <td>CGPA ≥ ${escapeHTML(String(j.eligibilityCGPA))}</td>
                        <td>Active</td>
                    </tr>
                `;
            });
            jobsListBody.innerHTML = html;
        }
    }

    // Render active applicants list
    if (appsListBody) {
        const snap = await getDocs(collection(db, "placementApplications"));
        const apps = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));

        if (apps.length === 0) {
            appsListBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No student job applications received.</td></tr>`;
        } else {
            // Sort by date desc
            apps.sort((a, b) => b.createdAt - a.createdAt);

            let html = "";
            apps.forEach(a => {
                html += `
                    <tr data-app-id="${escapeHTML(a.firestoreId)}">
                        <td>${escapeHTML(a.studentName)} (${escapeHTML(a.studentId)})</td>
                        <td><strong>${escapeHTML(a.companyName)}</strong> - ${escapeHTML(a.jobTitle)}</td>
                        <td>CGPA: ${escapeHTML(String(a.cgpa))}</td>
                        <td>
                            <select class="appStatusSelect" style="padding:2px; font-size:0.85rem;">
                                <option value="Applied" ${a.status === "Applied" ? "selected" : ""}>Applied</option>
                                <option value="Shortlisted" ${a.status === "Shortlisted" ? "selected" : ""}>Shortlisted</option>
                                <option value="Interviewing" ${a.status === "Interviewing" ? "selected" : ""}>Interviewing</option>
                                <option value="Offered" ${a.status === "Offered" ? "selected" : ""}>Offered</option>
                                <option value="Rejected" ${a.status === "Rejected" ? "selected" : ""}>Rejected</option>
                            </select>
                        </td>
                        <td>
                            <input type="text" class="offerUrlInput" value="${escapeHTML(a.offerLetterUrl || "")}" placeholder="Offer Letter URL" style="padding:4px; font-size:0.8rem; width:120px;">
                        </td>
                        <td>
                            <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="adminSaveApplicantStatus('${escapeHTML(a.firestoreId)}')">Save</button>
                        </td>
                    </tr>
                `;
            });
            appsListBody.innerHTML = html;
        }
    }

    // Submit new job posting
    window.submitCreateJobPosting = async function(e) {
        e.preventDefault();
        const company = document.getElementById("jobCompanyInput").value.trim();
        const title = document.getElementById("jobTitleInput").value.trim();
        const salary = parseFloat(document.getElementById("jobSalaryInput").value);
        const eligibilityCGPA = parseFloat(document.getElementById("jobCgpaInput").value);
        const description = document.getElementById("jobDescInput").value.trim();

        if (!company || !title || isNaN(salary) || isNaN(eligibilityCGPA)) {
            alert("Please fill all job fields.");
            return;
        }

        try {
            await addDoc(collection(db, "placementJobs"), {
                company,
                title,
                salary,
                eligibilityCGPA,
                description,
                active: "Yes",
                createdAt: Date.now()
            });

            alert("Job posting published!");
            document.getElementById("jobPostingForm").reset();
            window.location.reload();
        } catch (err) {
            alert("Error publishing job: " + err.message);
        }
    };

    window.adminSaveApplicantStatus = async function(appId) {
        const row = document.querySelector(`tr[data-app-id="${appId}"]`);
        const status = row.querySelector(".appStatusSelect").value;
        const offerLetterUrl = row.querySelector(".offerUrlInput").value.trim();

        try {
            await updateDoc(doc(db, "placementApplications", appId), {
                status,
                offerLetterUrl,
                lastUpdated: Date.now()
            });
            alert("Applicant selection status saved.");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    const jobForm = document.getElementById("jobPostingForm");
    if (jobForm) jobForm.addEventListener("submit", submitCreateJobPosting);
}

// Auto-run dashboards
if (document.getElementById("studentPlacementContainer")) {
    renderStudentPlacementPage();
}
if (document.getElementById("adminPlacementsContainer")) {
    renderAdminPlacementsPage();
}
