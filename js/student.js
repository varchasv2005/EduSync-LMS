// ─── student.js ────────────────────────────────────────────────────────────
// Student-facing features: the dashboard welcome message + notice feed
// (student-dashboard.html), the student's side of the teacher ↔ student chat
// (student-chat.html), and student ↔ student direct messages
// (student-messages.html).

import { loadStudents } from "./students.js";
import {db,collection,getDocs,addDoc,doc,updateDoc,query,where,orderBy,limit,onSnapshot} from "./firebase.js";
import { escapeHTML, getDateLabel, getTimeOnly } from "./utils.js";
import { students } from "./students.js";
import { getMessages, currentReceiverId, setCurrentReceiverId } from "./chat.js";

// ─── Welcome message (student-dashboard.html) ────────────────────────────────
const welcomeMessage = document.getElementById("welcomeMessage");
if (welcomeMessage) {
    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
    } else {
        welcomeMessage.textContent = `Welcome ${student.name}`;
    }
}

// ─── Notice: student reads in real-time (student-dashboard.html) ──────────────
const noticeBox = document.getElementById("noticeBox");
if (noticeBox) {
    onSnapshot(doc(db, "settings", "notice"), (snapshot) => {
        if (!snapshot.exists()) {
            noticeBox.innerHTML = "";
            return;
        }
        const data = snapshot.data();
        noticeBox.innerHTML = `<p>${escapeHTML(data.text)}</p>`;
    });
}

// ─── Student send message to teacher (student-chat.html) ─────────────────────
export async function sendStudentMessage() {
    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) return;

    const input = document.getElementById("studentMessage");
    const text = input.value.trim();
    if (!text) return;

    await addDoc(collection(db, "messages"), {
        studentId: student.id,
        sender: student.name,
        message: text,
        timestamp: Date.now(),
        deleted: false,
        read: false
    });

    input.value = "";
}

// ─── Student chat view (student-chat.html) ────────────────────────────────────
export async function loadStudentChat() {
    const chatBox = document.getElementById("chatBox");
    if (!chatBox) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) return;

    const messages = await getMessages(student.id);

    const readUpdates = messages
        .filter(m => m.studentId === student.id && m.sender === "Teacher" && !m.read)
        .map(m => updateDoc(doc(db, "messages", m.firestoreId), { read: true }));
    await Promise.all(readUpdates);

    let html = "";
    let previousDate = "";

    messages
        .filter(m => m.studentId === student.id)
        .forEach(message => {
            const currentDate = getDateLabel(message.timestamp);
            if (currentDate !== previousDate) {
                html += `<div class="dateSeparator">${currentDate}</div>`;
                previousDate = currentDate;
            }

            const messageClass = message.sender === student.name ? "sentMessage" : "receivedMessage";
            html += `
            <div class="${messageClass}">
                <div class="messageContent">
                    ${message.deleted ? "<em>This message was deleted</em>" : escapeHTML(message.message)}
                    <small>${getTimeOnly(message.timestamp)}</small>
                </div>
                ${!message.deleted && message.sender === student.name
                    ? `<button class="deleteMessageButton" onclick="deleteMessage('${escapeHTML(message.firestoreId)}')">🗑</button>`
                    : ""}
            </div>
            `;
        });

    chatBox.innerHTML = html;
    chatBox.scrollTop = chatBox.scrollHeight;
}

// ─── Student contacts list sidebar (student-messages.html) ───────────────────
export function loadStudentContacts() {
    const list = document.getElementById("studentContactList");
    if (!list) return;

    const currentStudent = JSON.parse(localStorage.getItem("loggedInStudent"));
    const currentMyId = currentStudent ? currentStudent.id : "";

    const otherStudents = students.filter(s => s.id !== currentMyId);

    if (otherStudents.length === 0) {
        list.innerHTML = "<div class='chatContact'>No other students registered yet</div>";
        return;
    }

    let html = "";
    otherStudents.forEach(student => {
        html += `
        <div class="chatContact" onclick="openStudentDM('${escapeHTML(student.id)}', this)">
            <strong>${escapeHTML(student.name)}</strong><br>
            <small>${escapeHTML(student.id)}</small>
        </div>
        `;
    });

    list.innerHTML = html;
}

// ─── Open student ↔ student DM (student-messages.html) ───────────────────────
export async function openStudentDM(receiverId, element) {
    setCurrentReceiverId(receiverId);

    document.querySelectorAll(".chatContact").forEach(c => c.classList.remove("activeContact"));
    if (element) element.classList.add("activeContact");

    const receiver = students.find(s => s.id === receiverId);
    const header = document.getElementById("dmHeader");
    if (header && receiver) {
        header.innerHTML = `
        <div>
            <strong>${escapeHTML(receiver.name)}</strong><br>
            <small>Student ID: ${escapeHTML(receiver.id)}</small>
        </div>
        `;
    }

    await loadStudentMessages();
}

// ─── Load student ↔ student DM messages ──────────────────────────────────────
export async function loadStudentMessages() {
    const chatBox = document.getElementById("studentDMBox");
    if (!chatBox || !currentReceiverId) return;

    const me = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!me) {
        alert("Please login as a student first!");
        return;
    }

    const conversationId =
        [me.id, currentReceiverId]
            .sort()
            .join("_");

    const q = query(
        collection(db, "studentMessages"),
        where("conversationId", "==", conversationId)
    );

    const snapshot = await getDocs(q);

    const messages = snapshot.docs
        .map(d => ({ firestoreId: d.id, ...d.data() }))
        .sort((a, b) => a.timestamp - b.timestamp);

    let html = "";
    let previousDate = "";

    messages.forEach(message => {
        const currentDate = getDateLabel(message.timestamp);
        if (currentDate !== previousDate) {
            html += `<div class="dateSeparator">${currentDate}</div>`;
            previousDate = currentDate;
        }

        const className = message.senderId === me.id ? "sentMessage" : "receivedMessage";
        html += `
        <div class="${className}">
            <div class="messageContent">
                ${escapeHTML(message.message)}
                <small>${getTimeOnly(message.timestamp)}</small>
            </div>
        </div>
        `;
    });

    chatBox.innerHTML = html;
    chatBox.scrollTop = chatBox.scrollHeight;
}

// ─── Send student ↔ student DM ────────────────────────────────────────────────
/*export async function sendStudentDM() {
    const me = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!me) {
        alert("You must be logged in as a student to send messages!");
        return;
    }

    const input = document.getElementById("studentDMInput");
    if (!input) return;

    const text = input.value.trim();
    if (!text || !currentReceiverId) return;

    const conversationId =
        [me.id, currentReceiverId]
            .sort()
            .join("_");

    await addDoc(collection(db, "studentMessages"), {
        senderId: me.id,
        receiverId: currentReceiverId,
        conversationId,
        senderName: me.name,
        message: text,
        timestamp: Date.now(),
        read: false,
        deleted: false
    });

    input.value = "";
}*/

export async function sendStudentDM() {

    const me = JSON.parse(localStorage.getItem("loggedInStudent"));

    if (!me) {
        alert("You must be logged in as a student to send messages!");
        return;
    }

    const input = document.getElementById("studentDMInput");

    if (!input) return;

    const text = input.value.trim();


    if (!text || !currentReceiverId) {
        return;
    }

    const conversationId = [me.id, currentReceiverId]
        .sort()
        .join("_");


    try {
        await addDoc(collection(db, "studentMessages"), {
            senderId: me.id,
            receiverId: currentReceiverId,
            conversationId,
            senderName: me.name,
            message: text,
            timestamp: Date.now(),
            read: false,
            deleted: false
        });

        input.value = "";
    } catch (err) {
        console.error("ADD DOC FAILED:", err);
    }
}

// ─── Expose functions used by inline onclick="" attributes in HTML ─────────────
window.sendStudentMessage = sendStudentMessage;
window.openStudentDM      = openStudentDM;
window.sendStudentDM      = sendStudentDM;


const contactList = document.getElementById("studentContactList");

if (contactList) {
    loadStudents().then(loadStudentContacts);
}

if (document.getElementById("chatBox")) {
    loadStudents().then(loadStudentChat);
}