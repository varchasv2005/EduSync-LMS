// ─── teacher.js ────────────────────────────────────────────────────────────
// Teacher-facing features: the dashboard notice board (teacher-dashboard.html)
// and the teacher's side of the teacher ↔ student chat (teacher-chat.html).

import { loadStudents } from "./students.js";
import { db, collection, doc, addDoc, updateDoc, setDoc } from "./firebase.js";
import { escapeHTML, getDateLabel, getTimeOnly } from "./utils.js";
import { students } from "./students.js";
import { getMessages, currentStudentId, setCurrentStudentId } from "./chat.js";

// ─── Notice: teacher publishes (teacher-dashboard.html) ──────────────────────
export async function saveNotice() {
    const noticeInput = document.getElementById("notice");
    if (!noticeInput) return;
    const notice = noticeInput.value.trim();
    if (!notice) {
        alert("Please enter a notice.");
        return;
    }
    await setDoc(doc(db, "settings", "notice"), {
        text: notice,
        timestamp: Date.now()
    });

    noticeInput.value = "";
    noticeInput.focus();

    alert("Notice published successfully!");
}

// ─── Teacher chat list sidebar (teacher-chat.html) ────────────────────────────
export async function loadChatList() {
    const chatList = document.getElementById("chatList");
    if (!chatList) return;

    const messages = await getMessages();
    const uniqueStudents = [...new Set(messages.map(m => m.studentId))];

    let html = "";
    uniqueStudents.forEach(id => {
        const student = students.find(s => s.id === id);
        if (!student) return;

        const unreadCount = messages.filter(
            m => m.studentId === id && m.sender !== "Teacher" && !m.read
        ).length;

        html += `
        <div class="chatContact" onclick="openChat('${escapeHTML(student.id)}')">
            <strong>${escapeHTML(student.name)}</strong><br>
            <small>${escapeHTML(student.id)}</small>
            ${unreadCount > 0 ? `<span class="unreadBadge">${unreadCount}</span>` : ""}
        </div>
        `;
    });

    chatList.innerHTML = html;
}

// ─── Teacher opens a student conversation (teacher-chat.html) ────────────────
// Set active style helper
function updateActiveChatContactInSidebar(studentId) {
    document.querySelectorAll(".chatContact").forEach(c => {
        c.classList.remove("activeContact");
        // Check if onclick attribute contains the studentId
        const clickAttr = c.getAttribute("onclick");
        if (clickAttr && clickAttr.includes(studentId)) {
            c.classList.add("activeContact");
        }
    });
}

export async function openChat(studentId) {
    setCurrentStudentId(studentId);

    updateActiveChatContactInSidebar(studentId);

    const student = students.find(s => s.id === studentId);
    const header = document.getElementById("chatHeader");
    if (header && student) {
        header.textContent = `${student.name} (${student.id})`;
    }

    const chatBox = document.getElementById("teacherChatBox");
    if (!chatBox) return;

    const messages = await getMessages(studentId);

    const readUpdates = messages
        .filter(m => m.studentId === studentId && m.sender !== "Teacher" && !m.read)
        .map(m => updateDoc(doc(db, "messages", m.firestoreId), { read: true }));
    await Promise.all(readUpdates);

    let html = "";
    let previousDate = "";

    messages
        .filter(m => m.studentId === studentId)
        .forEach(message => {
            const currentDate = getDateLabel(message.timestamp);
            if (currentDate !== previousDate) {
                html += `<div class="dateSeparator">${currentDate}</div>`;
                previousDate = currentDate;
            }

            const messageClass = message.sender === "Teacher" ? "sentMessage" : "receivedMessage";
            html += `
            <div class="${messageClass}">
                <div class="messageContent">
                    ${message.deleted ? "<em>This message was deleted</em>" : escapeHTML(message.message)}
                    <small>${getTimeOnly(message.timestamp)}</small>
                </div>
                ${!message.deleted && message.sender === "Teacher"
                    ? `<button class="deleteMessageButton" onclick="deleteMessage('${escapeHTML(message.firestoreId)}')">🗑</button>`
                    : ""}
            </div>
            `;
        });

    chatBox.innerHTML = html;
    chatBox.scrollTop = chatBox.scrollHeight;
}

// ─── Teacher send message (teacher-chat.html) ─────────────────────────────────
export async function sendTeacherMessage() {
    if (!currentStudentId) return;

    const input = document.getElementById("teacherReply");
    const text = input.value.trim();
    if (!text) return;

    await addDoc(collection(db, "messages"), {
        studentId: currentStudentId,
        sender: "Teacher",
        message: text,
        timestamp: Date.now(),
        deleted: false,
        read: false
    });

    input.value = "";
    await openChat(currentStudentId);
}

// ─── Expose functions used by inline onclick="" attributes in HTML ─────────────
window.saveNotice         = saveNotice;
window.openChat           = openChat;
window.sendTeacherMessage = sendTeacherMessage;


const chatList = document.getElementById("chatList");

if (chatList) {
    loadStudents().then(loadChatList);
}