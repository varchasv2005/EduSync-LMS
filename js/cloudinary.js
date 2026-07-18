const CLOUD_NAME = "n8h1vizb";
const UPLOAD_PRESET = "assignment_uploads";

export async function uploadAssignment(file) {

    const allowed = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain"
    ];

    if (!allowed.includes(file.type)) {
        throw new Error("Only PDF, DOC, DOCX and TXT files are allowed.");
    }

    if (file.size > 20 * 1024 * 1024) {
        throw new Error("Maximum file size is 20 MB.");
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", UPLOAD_PRESET);
    formData.append("folder", "assignments");

    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`,
        {
            method: "POST",
            body: formData
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error?.message || "Upload failed.");
    }

    return data;
}