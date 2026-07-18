// ─── library.js ─────────────────────────────────────────────────────────────
// Library module: track book issuing, return dates, catalog lists, and fines.

import { db, collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where } from "./firebase.js";
import { escapeHTML } from "./utils.js";

export async function getBooksCatalog() {
    const snap = await getDocs(collection(db, "books"));
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function getBorrowingHistory(studentId) {
    const q = query(
        collection(db, "libraryIssues"),
        where("studentId", "==", studentId)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));
}

export async function saveIssueBook(issueRecord) {
    await addDoc(collection(db, "libraryIssues"), {
        ...issueRecord,
        status: "Issued",
        returnDate: "",
        fineAmount: 0,
        createdAt: Date.now()
    });
}

// Calculate library fine ($10 per day overdue)
export function calculateOverdueFine(dueDateStr) {
    const due = new Date(dueDateStr);
    const today = new Date();
    if (today > due) {
        const diffTime = Math.abs(today - due);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays * 10;
    }
    return 0;
}

// Render student library page
export async function renderStudentLibraryPage() {
    const libraryContainer = document.getElementById("studentLibraryContainer");
    if (!libraryContainer) return;

    const student = JSON.parse(localStorage.getItem("loggedInStudent"));
    if (!student) {
        window.location.href = "login.html";
        return;
    }

    const books = await getBooksCatalog();
    const history = await getBorrowingHistory(student.id);

    // Render books catalog
    const catalogBody = document.getElementById("libraryCatalogBody");
    if (catalogBody) {
        if (books.length === 0) {
            catalogBody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">No books cataloged in the library.</td></tr>`;
        } else {
            let html = "";
            books.forEach(b => {
                let badgeColor = b.available !== "No" ? "var(--success)" : "var(--danger)";
                let badgeText = b.available !== "No" ? "Available" : "Checked Out";

                html += `
                    <tr>
                        <td><strong>${escapeHTML(b.title)}</strong></td>
                        <td>${escapeHTML(b.author)}</td>
                        <td>${escapeHTML(b.isbn || "-")}</td>
                        <td style="font-weight:600; color:${badgeColor};">${badgeText}</td>
                    </tr>
                `;
            });
            catalogBody.innerHTML = html;
        }
    }

    // Render borrowing history
    const historyBody = document.getElementById("libraryHistoryBody");
    if (historyBody) {
        if (history.length === 0) {
            historyBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No borrowing logs found.</td></tr>`;
        } else {
            // Sort by issueDate desc
            history.sort((a, b) => b.createdAt - a.createdAt);

            let html = "";
            history.forEach(h => {
                const fine = h.status === "Issued" ? calculateOverdueFine(h.dueDate) : (h.fineAmount || 0);
                let statusColor = h.status === "Issued" ? "var(--primary)" : "var(--success)";

                html += `
                    <tr>
                        <td><strong>${escapeHTML(h.bookTitle)}</strong></td>
                        <td>${escapeHTML(h.issueDate)}</td>
                        <td>${escapeHTML(h.dueDate)}</td>
                        <td style="font-weight:600; color:${statusColor};">${escapeHTML(h.status)}</td>
                        <td>${h.returnDate ? escapeHTML(h.returnDate) : "-"}</td>
                        <td style="font-weight:600; color:${fine > 0 ? "var(--danger)" : "var(--text-muted)"};">$${fine}</td>
                    </tr>
                `;
            });
            historyBody.innerHTML = html;
        }
    }
}

// Render admin library management
export async function renderAdminLibraryPage() {
    const adminPanel = document.getElementById("adminLibraryContainer");
    if (!adminPanel) return;

    const booksBody = document.getElementById("adminBooksBody");
    const issuesBody = document.getElementById("adminIssuesBody");

    const books = await getBooksCatalog();

    // Populate issue book select dropdown
    const bookSelect = document.getElementById("issueBookSelect");
    if (bookSelect && bookSelect.options.length <= 1) {
        books.forEach(b => {
            if (b.available !== "No") {
                const opt = document.createElement("option");
                opt.value = b.firestoreId;
                opt.textContent = `${b.title} [ISBN: ${b.isbn || ""}]`;
                opt.setAttribute("data-title", b.title);
                bookSelect.appendChild(opt);
            }
        });
    }

    // Render active books in database
    if (booksBody) {
        if (books.length === 0) {
            booksBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">No books cataloged in the library.</td></tr>`;
        } else {
            let html = "";
            books.forEach(b => {
                html += `
                    <tr>
                        <td><strong>${escapeHTML(b.title)}</strong></td>
                        <td>${escapeHTML(b.author)}</td>
                        <td>${escapeHTML(b.isbn || "-")}</td>
                        <td>${b.available !== "No" ? "Available" : "Issued"}</td>
                        <td>
                            <button type="button" class="btn danger" style="min-height:30px; padding:4px 8px; font-size:0.8rem; background:var(--danger);" onclick="deleteBookEntry('${escapeHTML(b.firestoreId)}')">Remove</button>
                        </td>
                    </tr>
                `;
            });
            booksBody.innerHTML = html;
        }
    }

    // Render active issue books list
    if (issuesBody) {
        const snap = await getDocs(collection(db, "libraryIssues"));
        const issues = snap.docs.map(d => ({ firestoreId: d.id, ...d.data() }));

        const activeIssues = issues.filter(i => i.status === "Issued");

        if (activeIssues.length === 0) {
            issuesBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No checked out books.</td></tr>`;
        } else {
            let html = "";
            activeIssues.forEach(i => {
                const fine = calculateOverdueFine(i.dueDate);
                html += `
                    <tr data-issue-id="${escapeHTML(i.firestoreId)}" data-book-id="${escapeHTML(i.bookId)}">
                        <td>${escapeHTML(i.studentId)}</td>
                        <td><strong>${escapeHTML(i.bookTitle)}</strong></td>
                        <td>${escapeHTML(i.issueDate)}</td>
                        <td>${escapeHTML(i.dueDate)}</td>
                        <td style="font-weight:600; color:${fine > 0 ? "var(--danger)" : "var(--text)"};">$${fine}</td>
                        <td>
                            <button type="button" class="btn" style="min-height:30px; padding:4px 8px; font-size:0.8rem;" onclick="adminReturnBook('${escapeHTML(i.firestoreId)}')">Mark Returned</button>
                        </td>
                    </tr>
                `;
            });
            issuesBody.innerHTML = html;
        }
    }

    // Submit add book form
    window.submitCreateBook = async function(e) {
        e.preventDefault();
        const title = document.getElementById("bookTitleInput").value.trim();
        const author = document.getElementById("bookAuthorInput").value.trim();
        const isbn = document.getElementById("bookIsbnInput").value.trim();

        if (!title || !author) {
            alert("Title and Author fields are required.");
            return;
        }

        try {
            await addDoc(collection(db, "books"), {
                title,
                author,
                isbn,
                available: "Yes",
                createdAt: Date.now()
            });

            alert("Book added successfully!");
            document.getElementById("bookCreationForm").reset();
            window.location.reload();
        } catch (err) {
            alert("Error adding book: " + err.message);
        }
    };

    // Submit issue book form
    window.submitIssueBookForm = async function(e) {
        e.preventDefault();
        const bookId = bookSelect.value;
        const studentId = document.getElementById("issueStudentIdInput").value.trim();
        const dueDate = document.getElementById("issueDueDateInput").value;

        if (!bookId || !studentId || !dueDate) {
            alert("Please fill all checkout fields.");
            return;
        }

        const selectedOpt = bookSelect.options[bookSelect.selectedIndex];
        const bookTitle = selectedOpt.getAttribute("data-title");

        try {
            const todayStr = new Date().toISOString().split("T")[0];
            await saveIssueBook({
                studentId,
                bookId,
                bookTitle,
                issueDate: todayStr,
                dueDate
            });

            // Mark book checked out
            await updateDoc(doc(db, "books", bookId), {
                available: "No"
            });

            alert("Book checked out successfully!");
            document.getElementById("bookIssueForm").reset();
            window.location.reload();
        } catch (err) {
            alert("Error checking out: " + err.message);
        }
    };

    window.adminReturnBook = async function(issueId) {
        const row = document.querySelector(`tr[data-issue-id="${issueId}"]`);
        const bookId = row.getAttribute("data-book-id");

        try {
            const fine = calculateOverdueFine(row.cells[3].textContent); // get due date
            const todayStr = new Date().toISOString().split("T")[0];

            await updateDoc(doc(db, "libraryIssues", issueId), {
                status: "Returned",
                returnDate: todayStr,
                fineAmount: fine,
                lastUpdated: Date.now()
            });

            // Mark book available again
            await updateDoc(doc(db, "books", bookId), {
                available: "Yes"
            });

            alert("Book marked as returned.");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    window.deleteBookEntry = async function(bookId) {
        if (!confirm("Are you sure you want to remove this book from the catalog?")) return;
        try {
            await deleteDoc(doc(db, "books", bookId));
            alert("Book removed from catalog.");
            window.location.reload();
        } catch (err) {
            alert("Error: " + err.message);
        }
    };

    const bookForm = document.getElementById("bookCreationForm");
    if (bookForm) bookForm.addEventListener("submit", submitCreateBook);

    const issueForm = document.getElementById("bookIssueForm");
    if (issueForm) issueForm.addEventListener("submit", submitIssueBookForm);
}

// Auto-run dashboards
if (document.getElementById("studentLibraryContainer")) {
    renderStudentLibraryPage();
}
if (document.getElementById("adminLibraryContainer")) {
    renderAdminLibraryPage();
}
