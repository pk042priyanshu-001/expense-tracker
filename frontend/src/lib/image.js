// Shrinks a photo in the browser before uploading it for bill scanning.
// Phone photos are often 3-8 MB; 1600px on the longest side is plenty to read a
// bill and usually comes out at 200-500 KB.
const MAX_SIDE = 1600;
const QUALITY = 0.85;

async function decode(file) {
    // createImageBitmap applies the photo's EXIF rotation in modern browsers.
    if ("createImageBitmap" in window) {
        try {
            return await createImageBitmap(file);
        } catch {
            // fall through to the <img> route
        }
    }

    const url = URL.createObjectURL(file);

    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

export function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

// Returns { base64, mimeType } ready for POST /api/scan.
export async function prepareBillPhoto(file) {
    if (!file.type.startsWith("image/")) {
        throw new Error("Please choose a photo (JPEG or PNG).");
    }

    let picture;

    try {
        picture = await decode(file);
    } catch {
        throw new Error("This photo format can't be opened here. Take the photo as JPEG, or use a screenshot.");
    }

    const width = picture.width;
    const height = picture.height;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; // transparent PNGs become white, not black
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close?.();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));

    if (!blob) {
        throw new Error("Couldn't process this photo. Please try another one.");
    }

    return { base64: await blobToBase64(blob), mimeType: "image/jpeg" };
}
