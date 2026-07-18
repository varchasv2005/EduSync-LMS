// ─── chat.js ───────────────────────────────────────────────────────────────
// Shared messaging state (which student/conversation is "active" right now),
// the getMessages/deleteMessage helpers used by both teacher and student
// chat views, the real-time Firestore listeners that keep everything in
// sync, and the "Enter to send" keydown bindings for all message boxes.
//
// teacher.js and student.js both import from here, and this file imports
// back from them to drive the real-time listeners — that's an intentional
// circular import. It's safe because every cross-file call here happens
// inside a callback (a Firestore listener or a keydown handler), never at
// top-level, so by the time any of it actually runs, every module has
// already finished loading.

import { db, collection, query, where, orderBy, getDocs, doc, updateDoc, onSnapshot } from "./firebase.js";
import { loadChatList, openChat, sendTeacherMessage } from "./teacher.js";
import { loadStudentChat, loadStudentMessages, sendStudentMessage, sendStudentDM } from "./student.js";
import { studentsLoaded } from "./students.js";

// ─── Shared state ─────────────────────────────────────────────────────────────
export let currentStudentId = null;
export let currentReceiverId = null;

export function setCurrentStudentId(id) {
    currentStudentId = id;
}

export function setCurrentReceiverId(id) {
    currentReceiverId = id;
}

export async function getMessages(studentId = null) {

    let q;

    if (studentId) {

        q = query(
            collection(db, "messages"),
            where("studentId", "==", studentId)
        );

    } else {

        q = query(
            collection(db, "messages")
        );

    }

    const snapshot = await getDocs(q);

    return snapshot.docs.map(doc => ({
        firestoreId: doc.id,
        ...doc.data()
    })).sort((a, b) => a.timestamp - b.timestamp);

}

// ─── Delete message soft delete ───────────────────────────────────────────────
export async function deleteMessage(firestoreId) {
    await updateDoc(doc(db, "messages", firestoreId), { deleted: true });
}

// ─── Real-time listener: teacher ↔ student messages ──────────────────────────
if (document.getElementById("chatBox") || document.getElementById("chatList") || document.getElementById("teacherChatBox")) {
    onSnapshot(collection(db, "messages"), () => {
        if (!studentsLoaded) return; // Wait until students finish loading
        if (document.getElementById("chatList")) loadChatList();
        if (document.getElementById("chatBox")) loadStudentChat();
        if (document.getElementById("teacherChatBox") && currentStudentId) openChat(currentStudentId);
    });
}

// ─── Real-time listener: student ↔ student DMs ───────────────────────────────
if (document.getElementById("studentDMBox")) {
    onSnapshot(collection(db, "studentMessages"), () => {
        if (currentReceiverId) loadStudentMessages();
    });
}

// ─── Enter key to send ────────────────────────────────────────────────────────
const studentMessageInput = document.getElementById("studentMessage");
if (studentMessageInput) {
    studentMessageInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendStudentMessage();
        }
    });
}

const teacherReplyInput = document.getElementById("teacherReply");
if (teacherReplyInput) {
    teacherReplyInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendTeacherMessage();
        }
    });
}

const studentDMInputEl = document.getElementById("studentDMInput");
if (studentDMInputEl) {
    studentDMInputEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendStudentDM();
        }
    });
}

// ─── Expose functions used by inline onclick="" attributes in HTML ─────────────
window.deleteMessage = deleteMessage;
