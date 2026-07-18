// ─── fees.js ────────────────────────────────────────────────────────────────
// Fees module logic: manage fee categories, due dates, late fee penalties, and payments.

import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "./firebase.js";
import { escapeHTML } from "./utils.js";
import { students, loadStudents } from "./students.js";

export async function getStudentFees(studentId) {
    const q = query(
        collection(db, "fees"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function saveFeeRecord(feeRecord) {
    const q = query(
        collection(db, "fees"),
        where("studentId", "==", feeRecord.studentId),
        where("feeType", "==", feeRecord.feeType)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
        await updateDoc(doc(db, "fees", snap.docs[0].id), {
            ...feeRecord,
            lastUpdated: Date.now()
        });
    } else {
        await addDoc(collection(db, "fees"), {
            ...feeRecord,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        });
    }
}

// Calculate late fee based on due date
export function calculateLateFee(dueDateStr, amount, paymentStatus) {
    if (paymentStatus === "Paid") return 0;
    const due = new Date(dueDateStr);
    const today = new Date();
    if (today > due) {
        const diffTime = Math.abs(today - due);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays * 50; // $50/INR 50 per day late fee penalty
    }
    return 0;
}

// Render student fee dashboard
export async function renderStudentFeeDashboard() {
    const dashboard = document.getElementById("studentFeeDashboard");
    if (!dashboard) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    const fees = await getStudentFees(student.id);

    let totalDue = 0;
    let totalPaid = 0;

    fees.forEach(f => {
        const penalty = calculateLateFee(f.dueDate, f.amount, f.paymentStatus);
        if (f.paymentStatus === "Paid") {
            totalPaid += parseFloat(f.amount);
        } else {
            totalDue += parseFloat(f.amount) + penalty;
        }
    });

    const totalDueEl = document.getElementById("feeTotalDueVal");
    const totalPaidEl = document.getElementById("feeTotalPaidVal");
    if (totalDueEl) totalDueEl.textContent = `$${totalDue.toFixed(2)}`;
    if (totalPaidEl) totalPaidEl.textContent = `$${totalPaid.toFixed(2)}`;

    const listBody = document.getElementById("feeRecordsTableBody");
    if (listBody) {
        if (fees.length === 0) {
            listBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No fee charges recorded yet.</td></tr>`;
            return;
        }

        let html = "";
        fees.forEach(f => {
            const penalty = calculateLateFee(f.dueDate, f.amount, f.paymentStatus);
            const overallAmount = parseFloat(f.amount) + penalty;
            let statusColor = "var(--danger)";
            if (f.paymentStatus === "Paid") statusColor = "var(--success)";

            html += `
                <tr>
                    <td>${escapeHTML(f.feeType)}</td>
                    <td>$${escapeHTML(String(f.amount))}</td>
                    <td>$${escapeHTML(String(penalty))}</td>
                    <td>$${escapeHTML(String(overallAmount))}</td>
                    <td>${escapeHTML(f.dueDate)}</td>
                    <td style="font-weight:600; color:${statusColor};">${escapeHTML(f.paymentStatus)}</td>
                </tr>
            `;
        });
        listBody.innerHTML = html;
    }
}

// Render admin fee bill management panel
export async function renderAdminFeePanel() {
    const adminPanel = document.getElementById("adminFeePanelContainer");
    if (!adminPanel) return;

    await loadStudents();

    const studentSelect = document.getElementById("feeStudentSelect");
    if (studentSelect && studentSelect.options.length <= 1) {
        students.forEach(s => {
            const opt = document.createElement("option");
            opt.value = s.id;
            opt.textContent = `${s.name} (${s.id})`;
            studentSelect.appendChild(opt);
        });
    }

    const feeListBody = document.getElementById("adminFeeListBody");

    window.loadAdminFeeRecords = async function() {
        const stuId = studentSelect.value;
        if (!stuId) {
            feeListBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">Select a student to load billing entries.</td></tr>`;
            return;
        }

        const fees = await getStudentFees(stuId);
        if (fees.length === 0) {
            feeListBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No billing entries configured.</td></tr>`;
            return;
        }

        let html = "";
        fees.forEach(f => {
            const penalty = calculateLateFee(f.dueDate, f.amount, f.paymentStatus);
            html += `
                <tr>
                    <td>${escapeHTML(f.feeType)}</td>
                    <td>$${escapeHTML(String(f.amount))}</td>
                    <td>$${escapeHTML(String(penalty))}</td>
                    <td>${escapeHTML(f.dueDate)}</td>
                    <td style="font-weight:600;">${escapeHTML(f.paymentStatus)}</td>
                    <td>
                        ${f.paymentStatus === "Unpaid" 
                            ? `<button type="button" class="btn" onclick="adminMarkFeePaid('${escapeHTML(f.studentId)}', '${escapeHTML(f.feeType)}')">Mark Paid</button>`
                            : "Completed"
                        }
                    </td>
                </tr>
            `;
        });
        feeListBody.innerHTML = html;
    };

    window.adminMarkFeePaid = async function(stuId, feeType) {
        try {
            const q = query(
                collection(db, "fees"),
                where("studentId", "==", stuId),
                where("feeType", "==", feeType)
            );
            const snap = await getDocs(q);
            if (!snap.empty) {
                await updateDoc(doc(db, "fees", snap.docs[0].id), {
                    paymentStatus: "Paid",
                    lastUpdated: Date.now()
                });
                alert("Fee status updated to Paid.");
                loadAdminFeeRecords();
            }
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    window.submitCreateFeeBill = async function(e) {
        e.preventDefault();
        const stuId = studentSelect.value;
        const feeType = document.getElementById("billFeeType").value;
        const amount = parseFloat(document.getElementById("billAmountInput").value);
        const dueDate = document.getElementById("billDueDateInput").value;

        if (!stuId || !feeType || isNaN(amount) || !dueDate) {
            alert("Please fill all billing fields.");
            return;
        }

        try {
            const addBtn = document.getElementById("createBillBtn");
            addBtn.textContent = "Creating Bill...";
            addBtn.disabled = true;

            await saveFeeRecord({
                studentId: stuId,
                feeType,
                amount,
                dueDate,
                paymentStatus: "Unpaid"
            });

            alert("Invoice created successfully.");
            document.getElementById("feeBillingForm").reset();
            loadAdminFeeRecords();
        } catch (err) {
            alert("Error: " + err.message);
        } finally {
            const addBtn = document.getElementById("createBillBtn");
            addBtn.textContent = "Create Invoice";
            addBtn.disabled = false;
        }
    };

    const form = document.getElementById("feeBillingForm");
    if (form) {
        form.addEventListener("submit", submitCreateFeeBill);
    }
}

// Auto-run dashboards
if (document.getElementById("studentFeeDashboard")) {
    renderStudentFeeDashboard();
}
if (document.getElementById("adminFeePanelContainer")) {
    renderAdminFeePanel();
}
