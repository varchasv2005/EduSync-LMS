// ─── events.js ──────────────────────────────────────────────────────────────
// Events module: configure technical, sports, and cultural events; student registers, attendance and certificates logs.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { students, loadStudents } from "./students.js";

export async function getEventsList() {
    const snap = await getDocs(collection(db, "events"));
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getEventRegistrations(studentId) {
    const q = query(
        collection(db, "eventRegistrations"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function renderStudentEventsPage() {
    const panel = document.getElementById("studentEventsContainer");
    if (!panel) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    const events = await getEventsList();
    const regs = await getEventRegistrations(student.id);

    // Render events list
    const listBody = document.getElementById("eventsListBody");
    if (listBody) {
        if (events.length === 0) {
            listBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No university events scheduled.</td></tr>`;
        } else {
            let html = "";
            events.forEach(e => {
                const registered = regs.find(r => r.eventId === e.firestoreId);
                let actionBtn = "";

                if (registered) {
                    actionBtn = `<span style="font-weight:600; color:var(--success);">Registered</span>`;
                } else {
                    actionBtn = `<button type="button" class="btn" onclick="registerForEvent('${escapeHTML(e.firestoreId)}', '${escapeHTML(e.title)}')">Register</button>`;
                }

                html += `
                    <tr>
                        <td><strong>${escapeHTML(e.title)}</strong></td>
                        <td>${escapeHTML(e.type)}</td>
                        <td>${escapeHTML(e.date)}</td>
                        <td>${escapeHTML(e.venue || "-")}</td>
                        <td>${actionBtn}</td>
                    </tr>
                `;
            });
            listBody.innerHTML = html;
        }
    }

    // Render registrations & certificates
    const certBody = document.getElementById("eventsCertificatesBody");
    if (certBody) {
        const attendedRegs = regs.filter(r => r.attended === "Yes");
        if (attendedRegs.length === 0) {
            certBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">No participation certificates available. Attended events will display here.</td></tr>`;
        } else {
            let html = "";
            attendedRegs.forEach(r => {
                html += `
                    <tr>
                        <td><strong>${escapeHTML(r.eventTitle)}</strong></td>
                        <td>Attended</td>
                        <td>${r.certificateUrl ? `<a href="${escapeHTML(r.certificateUrl)}" target="_blank" class="download-link-btn">Download Certificate</a>` : "Generating..."}</td>
                    </tr>
                `;
            });
            certBody.innerHTML = html;
        }
    }

    window.registerForEvent = async function(eventId, eventTitle) {
        try {
            await addDoc(collection(db, "eventRegistrations"), {
                eventId,
                eventTitle,
                studentId: student.id,
                studentName: student.name,
                attended: "No",
                certificateUrl: "",
                createdAt: Date.now()
            });

            alert("Registered successfully!");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };
}

// Render admin events management
export async function renderAdminEventsPage() {
    const adminPanel = document.getElementById("adminEventsContainer");
    if (!adminPanel) return;

    const eventsListBody = document.getElementById("adminEventsListBody");
    const attendeesListBody = document.getElementById("adminEventAttendeesListBody");

    const events = await getEventsList();

    // Render scheduled list
    if (eventsListBody) {
        if (events.length === 0) {
            eventsListBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No events scheduled.</td></tr>`;
        } else {
            let html = "";
            events.forEach(e => {
                html += `
                    <tr>
                        <td><strong>${escapeHTML(e.title)}</strong></td>
                        <td>${escapeHTML(e.type)}</td>
                        <td>${escapeHTML(e.date)}</td>
                        <td>${escapeHTML(e.venue || "-")}</td>
                        <td>Scheduled</td>
                    </tr>
                `;
            });
            html += ``;
            eventsListBody.innerHTML = html;
        }
    }

    // Render registered candidates & check-in roster
    if (attendeesListBody) {
        const snap = await getDocs(collection(db, "eventRegistrations"));
        const regs = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));

        if (regs.length === 0) {
            attendeesListBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No students registered for any events.</td></tr>`;
        } else {
            // Sort by date desc
            regs.sort((a, b) => b.createdAt - a.createdAt);

            let html = "";
            regs.forEach(r => {
                html += `
                    <tr data-reg-id="${escapeHTML(r.firestoreId)}">
                        <td>${escapeHTML(r.studentName)} (${escapeHTML(r.studentId)})</td>
                        <td><strong>${escapeHTML(r.eventTitle)}</strong></td>
                        <td>
                            <select class="eventAttendedSelect" style="padding:2px; font-size:0.85rem;">
                                <option value="No" ${r.attended === "No" ? "selected" : ""}>Absent</option>
                                <option value="Yes" ${r.attended === "Yes" ? "selected" : ""}>Attended</option>
                            </select>
                        </td>
                        <td>
                            <input type="text" class="certUrlInput" value="${escapeHTML(r.certificateUrl || "")}" placeholder="Certificate PDF URL" style="padding:4px; font-size:0.8rem; width:120px;">
                        </td>
                        <td>
                            <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="adminSaveAttendeeStatus('${escapeHTML(r.firestoreId)}')">Save</button>
                        </td>
                    </tr>
                `;
            });
            attendeesListBody.innerHTML = html;
        }
    }

    // Submit new event
    window.submitCreateEventForm = async function(e) {
        e.preventDefault();
        const title = document.getElementById("eventTitleInput").value.trim();
        const type = document.getElementById("eventTypeSelect").value;
        const date = document.getElementById("eventDateInput").value;
        const venue = document.getElementById("eventVenueInput").value.trim();
        const description = document.getElementById("eventDescInput").value.trim();

        if (!title || !type || !date || !venue) {
            alert("Please fill all event fields.");
            return;
        }

        try {
            await addDoc(collection(db, "events"), {
                title,
                type,
                date,
                venue,
                description,
                createdAt: Date.now()
            });

            alert("Event created successfully!");
            document.getElementById("eventCreationForm").reset();
            window.location.reload();
        } catch (err) {
            alert("Error scheduling event: " + err.message);
        }
    };

    window.adminSaveAttendeeStatus = async function(regId) {
        const row = document.querySelector(`tr[data-reg-id="${regId}"]`);
        const attended = row.querySelector(".eventAttendedSelect").value;
        const certificateUrl = row.querySelector(".certUrlInput").value.trim();

        try {
            await updateDoc(doc(db, "eventRegistrations", regId), {
                attended,
                certificateUrl,
                lastUpdated: Date.now()
            });
            alert("Attendance and participation certificate saved.");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    const eventForm = document.getElementById("eventCreationForm");
    if (eventForm) eventForm.addEventListener("submit", submitCreateEventForm);
}

// Auto-run dashboards
if (document.getElementById("studentEventsContainer")) {
    renderStudentEventsPage();
}
if (document.getElementById("adminEventsContainer")) {
    renderAdminEventsPage();
}
