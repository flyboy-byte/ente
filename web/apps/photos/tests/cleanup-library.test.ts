import type { EnteFile } from "ente-media/file";
import type { MLStatus } from "ente-new/photos/services/ml";
import { beforeEach, expect, test, vi } from "vitest";
import {
    cleanupFiles,
    loadCleanupContext,
    trashCleanupSelection,
} from "../src/services/cleanup/library";
import { screenshots, unnamedFaces } from "../src/services/cleanup/strategies";
const mocks = vi.hoisted(() => ({
    files: vi.fn(),
    collections: vi.fn(),
    trash: vi.fn(),
    status: vi.fn<() => MLStatus | undefined>(),
    pullPeople: vi.fn(),
    people: vi.fn(),
    faces: vi.fn(),
}));
vi.mock("ente-new/photos/services/ml", () => ({
    isMLSupported: true,
    isMLEnabled: () => true,
    mlStatusSnapshot: mocks.status,
}));
vi.mock("ente-new/photos/services/account-keys", () => ({
    ensureMasterKeyFromSession: () => Promise.resolve("test-key"),
}));
vi.mock("ente-new/photos/services/user-entity", () => ({
    pullUserEntities: mocks.pullPeople,
}));
vi.mock("ente-accounts/services/user", () => ({
    ensureLocalUser: () => ({ id: 1 }),
}));
vi.mock("ente-new/photos/services/collection", () => ({
    savedNormalCollections: mocks.collections,
    moveToTrash: mocks.trash,
}));
vi.mock("ente-new/photos/services/file", () => ({
    computeNormalCollectionFilesFromSaved: mocks.files,
}));
vi.mock("ente-new/photos/services/ml/db", () => ({
    savedFaceIndexes: mocks.faces,
}));
vi.mock("ente-new/photos/services/ml/people", () => ({
    reconstructPeopleState: mocks.people,
}));

const file = (id: number, collectionID = 10, ownerID = 1) =>
    ({ id, collectionID, ownerID }) as EnteFile;
beforeEach(() => {
    vi.resetAllMocks();
    mocks.collections.mockResolvedValue([
        { id: 10, owner: { id: 1 } },
        { id: 20, owner: { id: 2 } },
    ]);
    mocks.files.mockResolvedValue([
        file(1),
        file(1),
        file(2, 20),
        file(3, 10, 2),
    ]);
    mocks.trash.mockResolvedValue(undefined);
    mocks.status.mockReturnValue({
        phase: "done",
        nSyncedFiles: 1,
        nTotalFiles: 1,
    });
    mocks.pullPeople.mockResolvedValue(undefined);
    mocks.faces.mockResolvedValue([]);
    mocks.people.mockResolvedValue({ personByFaceID: new Map() });
});
test("a face scan waits for saved names to sync before reconstructing people", async () => {
    let finish!: () => void;
    mocks.pullPeople.mockImplementation(
        () =>
            new Promise<void>((resolve) => {
                finish = resolve;
            }),
    );
    const loading = loadCleanupContext(unnamedFaces);
    await vi.waitFor(() =>
        expect(mocks.pullPeople).toHaveBeenCalledWith("cgroup", "test-key"),
    );
    expect(mocks.people).not.toHaveBeenCalled();
    finish();
    await loading;
    expect(mocks.people).toHaveBeenCalledOnce();
});
test("loading indexes cannot be mistaken for a completed face scan", async () => {
    mocks.status.mockReturnValue({
        phase: "fetching",
        nSyncedFiles: 0,
        nTotalFiles: 3344,
    });
    await expect(loadCleanupContext(unnamedFaces)).rejects.toThrow(
        "still loading",
    );
    expect(mocks.people).not.toHaveBeenCalled();
});
test("a failed named-person sync stops the scan rather than classifying everyone as unnamed", async () => {
    mocks.pullPeople.mockRejectedValue(new Error("Names could not sync"));
    await expect(loadCleanupContext(unnamedFaces)).rejects.toThrow(
        "Names could not sync",
    );
    expect(mocks.people).not.toHaveBeenCalled();
});
test("non-face strategies do not wait for machine learning", async () => {
    mocks.status.mockReturnValue({ phase: "disabled" });
    await loadCleanupContext(screenshots);
    expect(mocks.pullPeople).not.toHaveBeenCalled();
    expect(mocks.faces).not.toHaveBeenCalled();
});
test("dedupes memberships and excludes other owners and unowned collections", async () => {
    expect((await cleanupFiles()).map((f) => f.id)).toEqual([1]);
    expect(mocks.files).toHaveBeenCalledWith(1);
});
test("trashes only confirmed IDs and waits for refresh", async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    await trashCleanupSelection(new Set([1]), refresh);
    expect(mocks.trash).toHaveBeenCalledExactlyOnceWith([file(1)]);
    expect(refresh).toHaveBeenCalledOnce();
});
test("refuses a stale selection before making any mutation", async () => {
    await expect(
        trashCleanupSelection(new Set([1, 2]), vi.fn()),
    ).rejects.toThrow("library changed");
    expect(mocks.trash).not.toHaveBeenCalled();
});
test("refreshes after a partial batch failure and propagates the error", async () => {
    mocks.trash.mockRejectedValue(new Error("network failed"));
    const refresh = vi.fn().mockResolvedValue(undefined);
    await expect(trashCleanupSelection(new Set([1]), refresh)).rejects.toThrow(
        "network failed",
    );
    expect(refresh).toHaveBeenCalledOnce();
});
test("an empty selection cannot mutate the library", async () => {
    await trashCleanupSelection(new Set(), vi.fn());
    expect(mocks.trash).not.toHaveBeenCalled();
});
