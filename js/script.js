// ─── script.js ────────────────────────────────────────────────────────────────
// Single entry point for all pages (unchanged filename, so no HTML edits are
// needed). It only imports the feature modules below — each one registers
// its own DOM listeners and runs its own bootstrap logic as a side effect of
// being imported, exactly like the original single-file version did.

import "./utils.js";
import "./navigation.js";
import "./theme.js";
import "./students.js";
import "./subjects.js";
import "./courses.js";
import "./teacher.js";
import "./student.js";
import "./chat.js";
import "./auth.js";
import "./profile.js";

// teacherAssignments.js MUST be imported before studentAssignments.js so that
// window.__cloudinaryFormOwner is set before studentAssignments.js runs its
// upload form guard check on teacher-assignments.html.
import "./teacherAssignments.js";
import "./studentAssignments.js";

import "./sections.js";

import { loadTeacherAssignments } from "./assignments.js";
import "./assignments.js";

// University ERP Modules
import "./attendance.js";
import "./timetable.js";
import "./examination.js";
import "./fees.js";
import "./leaves.js";
import "./library.js";
import "./placements.js";
import "./events.js";
import "./announcements.js";
import "./notifications.js";
import "./globalsearch.js";
import "./teacherProfile.js";

if (document.getElementById("assignmentList")) {
    loadTeacherAssignments();
}