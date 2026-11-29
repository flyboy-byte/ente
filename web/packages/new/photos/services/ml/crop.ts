import { blobCache } from "ente-base/blob-cache";
import log from "ente-base/log";
import type { EnteFile } from "ente-media/file";
import { fetchRenderableEnteFileBlob } from "./blob";
import type { Box, FaceIndex } from "./face";
import { clamp } from "./math";

// Face crops are local-only and must be regenerated on other clients.
export const regenerateFaceCrops = async (
    file: EnteFile,
    faceIndex: FaceIndex,
) => {
    const renderableBlob = await fetchRenderableEnteFileBlob(file);
    const imageBitmap = await createImageBitmap(renderableBlob);

    try {
        await saveFaceCrops(imageBitmap, faceIndex);
    } finally {
        imageBitmap.close();
    }
};

// Native crops are index-aligned with faces; null slots must be skipped.
export const saveFaceCropBlobs = async (
    faceCrops: (Uint8Array<ArrayBuffer> | null)[],
    faceIndex: FaceIndex,
) => {
    const cache = await blobCache("face-crops");

    return Promise.all(
        faceIndex.faces.flatMap(({ faceID }, i) => {
            const crop = faceCrops[i];
            return crop
                ? [cache.put(faceID, new Blob([crop], { type: "image/jpeg" }))]
                : [];
        }),
    );
};

const saveFaceCrops = async (
    imageBitmap: ImageBitmap,
    faceIndex: FaceIndex,
) => {
    const cache = await blobCache("face-crops");

    return Promise.all(
        faceIndex.faces.map(async ({ faceID, detection }) => {
            try {
                const crop = await extractFaceCrop(imageBitmap, detection.box);
                if (crop) await cache.put(faceID, crop);
                else log.warn(`Skipping invalid face crop ${faceID}`);
            } catch (error) {
                // One broken crop must not prevent the other faces from loading.
                log.warn(`Failed to regenerate face crop ${faceID}`, error);
            }
        }),
    );
};

const extractFaceCrop = async (imageBitmap: ImageBitmap, faceBox: Box) => {
    const { width: imageWidth, height: imageHeight } = imageBitmap;
    if (
        ![
            imageWidth,
            imageHeight,
            faceBox.x,
            faceBox.y,
            faceBox.width,
            faceBox.height,
        ].every(Number.isFinite) ||
        imageWidth <= 0 ||
        imageHeight <= 0 ||
        faceBox.width <= 0 ||
        faceBox.height <= 0 ||
        faceBox.x >= 1 ||
        faceBox.y >= 1 ||
        faceBox.x + faceBox.width <= 0 ||
        faceBox.y + faceBox.height <= 0
    )
        return undefined;

    // Detection boxes use normalized 0–1 coordinates.
    const faceX = faceBox.x * imageWidth;
    const faceY = faceBox.y * imageHeight;
    const faceWidth = faceBox.width * imageWidth;
    const faceHeight = faceBox.height * imageHeight;

    // Reduce padding symmetrically when a face is near an image edge.
    const regularPadding = 0.4;
    const minimumPadding = 0.1;
    const xCrop = faceX - faceWidth * regularPadding;
    const xOvershoot = Math.abs(Math.min(0, xCrop)) / faceWidth;
    const widthCrop =
        faceWidth * (1 + 2 * regularPadding) -
        2 * Math.min(xOvershoot, regularPadding - minimumPadding) * faceWidth;

    const yCrop = faceY - faceHeight * regularPadding;
    const yOvershoot = Math.abs(Math.min(0, yCrop)) / faceHeight;
    const heightCrop =
        faceHeight * (1 + 2 * regularPadding) -
        2 * Math.min(yOvershoot, regularPadding - minimumPadding) * faceHeight;

    const x = clamp(xCrop, 0, imageWidth);
    const y = clamp(yCrop, 0, imageHeight);
    const width = clamp(widthCrop, 0, imageWidth - x);
    const height = clamp(heightCrop, 0, imageHeight - y);

    // Clipping can leave no overlap; extreme coordinates can overflow during math.
    if (
        ![x, y, width, height].every(Number.isFinite) ||
        width <= 0 ||
        height <= 0
    )
        return undefined;
    const outputWidth = Math.ceil(width);
    const outputHeight = Math.ceil(height);
    if (outputWidth > 0xffff_ffff || outputHeight > 0xffff_ffff)
        return undefined;
    const canvas = new OffscreenCanvas(outputWidth, outputHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not create a face crop canvas context");
    ctx.imageSmoothingQuality = "high";

    ctx.drawImage(
        imageBitmap,
        x,
        y,
        width,
        height,
        0,
        0,
        outputWidth,
        outputHeight,
    );

    return canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 });
};
