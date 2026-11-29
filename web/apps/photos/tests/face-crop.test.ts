import type { EnteFile } from "ente-media/file";
import { regenerateFaceCrops } from "ente-new/photos/services/ml/crop";
import type { Box, FaceIndex } from "ente-new/photos/services/ml/face";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ put: vi.fn(), fetchBlob: vi.fn() }));
vi.mock("ente-base/blob-cache", () => ({
    blobCache: () => Promise.resolve({ put: mocks.put }),
}));
vi.mock("ente-new/photos/services/ml/blob", () => ({
    fetchRenderableEnteFileBlob: mocks.fetchBlob,
}));
vi.mock("ente-base/log", () => ({ default: { warn: vi.fn() } }));

const file = { id: 1 } as EnteFile;
const validBox: Box = { x: 0.4, y: 0.4, width: 0.1, height: 0.1 };
const index = (...boxes: Box[]): FaceIndex => ({
    width: 100,
    height: 80,
    faces: boxes.map((box, i) => ({
        faceID: `1_${i}`,
        detection: { box, landmarks: [] },
        score: 1,
        blur: 0,
        embedding: [],
    })),
});
const close = vi.fn();
const drawImage = vi.fn();
const convertToBlob = vi.fn();
const canvas = vi.fn(function (width: number, height: number) {
    if (
        ![width, height].every(
            (n) => Number.isSafeInteger(n) && n > 0 && n <= 0xffff_ffff,
        )
    ) {
        throw new TypeError("Value is not of type 'unsigned long'");
    }
    return {
        getContext: () => ({ drawImage, imageSmoothingQuality: "low" }),
        convertToBlob,
    };
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchBlob.mockResolvedValue(new Blob());
    mocks.put.mockResolvedValue(undefined);
    convertToBlob.mockReset().mockResolvedValue(new Blob(["crop"]));
    vi.stubGlobal(
        "createImageBitmap",
        vi.fn().mockResolvedValue({ width: 100, height: 80, close }),
    );
    vi.stubGlobal("OffscreenCanvas", canvas);
});
afterEach(() => vi.unstubAllGlobals());

test.each([
    { ...validBox, width: 0 },
    { ...validBox, height: 0 },
    { ...validBox, width: -1 },
    { ...validBox, height: -1 },
    { ...validBox, x: NaN },
    { ...validBox, y: Infinity },
    { ...validBox, width: NaN },
    { ...validBox, height: Infinity },
    { ...validBox, x: 2 },
    { ...validBox, y: 2 },
    { ...validBox, x: -2 },
])(
    "invalid or non-overlapping face box cannot reach OffscreenCanvas: %j",
    async (box) => {
        await expect(
            regenerateFaceCrops(file, index(box)),
        ).resolves.toBeUndefined();
        expect(canvas).not.toHaveBeenCalled();
        expect(mocks.put).not.toHaveBeenCalled();
        expect(close).toHaveBeenCalledOnce();
    },
);
test("a bad face does not prevent a valid face from being cached", async () => {
    await regenerateFaceCrops(file, index({ ...validBox, width: 0 }, validBox));
    expect(canvas).toHaveBeenCalledOnce();
    expect(mocks.put).toHaveBeenCalledExactlyOnceWith("1_1", expect.any(Blob));
    expect(close).toHaveBeenCalledOnce();
});
test("subpixel crops produce positive integer canvas dimensions", async () => {
    await regenerateFaceCrops(
        file,
        index({ ...validBox, width: 0.0001, height: 0.0001 }),
    );
    expect(canvas).toHaveBeenCalledExactlyOnceWith(1, 1);
    expect(mocks.put).toHaveBeenCalledOnce();
});
test("partially out-of-bounds faces are still cropped inside the image", async () => {
    await regenerateFaceCrops(file, index({ ...validBox, x: -0.02, y: -0.02 }));
    expect(mocks.put).toHaveBeenCalledOnce();
    const [, x, y, width, height] = drawImage.mock.calls[0]! as [
        unknown,
        number,
        number,
        number,
        number,
    ];
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(100);
    expect(y + height).toBeLessThanOrEqual(80);
});
test("a failed canvas conversion is isolated to that face and the bitmap is closed", async () => {
    convertToBlob.mockRejectedValueOnce(new Error("Canvas conversion failed"));
    await regenerateFaceCrops(file, index(validBox, validBox));
    expect(mocks.put).toHaveBeenCalledExactlyOnceWith("1_1", expect.any(Blob));
    expect(close).toHaveBeenCalledOnce();
});
