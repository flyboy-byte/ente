import type { EnteFile } from "ente-media/file";
import type { Person } from "ente-new/photos/services/ml/people";
import { beforeEach, expect, test, vi } from "vitest";
import {
    personTrashConfirmation,
    preparePeopleTrash,
    preparePersonTrash,
    selectedUnnamedPeople,
} from "../src/services/cleanup/person-trash";
const { cleanupFiles } = vi.hoisted(() => ({ cleanupFiles: vi.fn() }));
vi.mock("../src/services/cleanup/library", () => ({ cleanupFiles }));

beforeEach(() => {
    vi.resetAllMocks();
    // Eligibility comes from the shared library loader, not the named-person switch.
    cleanupFiles.mockResolvedValue([
        { id: 1 },
        { id: 2, metadata: { title: "photo-with-named-friend.jpg" } },
        { id: 99 },
    ] as EnteFile[]);
});

test("uses every eligible file in the reviewed person group, including mixed-person photos", async () => {
    const plan = await preparePersonTrash({ fileIDs: [1, 2] });
    expect([...plan.fileIDs]).toEqual([1, 2]);
    expect(plan.excludedCount).toBe(0);
});
test("multiple people share one deduplicated eligible batch and exclusion count", async () => {
    const plan = await preparePeopleTrash([
        { fileIDs: [1, 2] },
        { fileIDs: [2, 3, 3] },
    ]);
    expect([...plan.fileIDs]).toEqual([1, 2]);
    expect(plan.excludedCount).toBe(1);
});
test("only selected unnamed people qualify; removed or newly named selections are dropped", () => {
    const people = [
        { id: "a", name: undefined },
        { id: "b", name: "" },
        { id: "c", name: "Logan" },
        { id: "d", name: undefined },
        { id: "e", name: "  " },
    ] as Person[];
    expect(
        selectedUnnamedPeople(
            people,
            new Set(["a", "b", "c", "e", "gone"]),
        ).map((p) => p.id),
    ).toEqual(["a", "b", "e"]);
    people[0]!.name = "Saved friend";
    expect(
        selectedUnnamedPeople(people, new Set(["a", "b"])).map((p) => p.id),
    ).toEqual(["b"]);
});
test("multi-person confirmation states both counts and does not execute until confirmed", async () => {
    const confirm = vi.fn().mockResolvedValue(undefined);
    const plan = await preparePeopleTrash([
        { fileIDs: [1, 2] },
        { fileIDs: [2] },
    ]);
    const attributes = personTrashConfirmation(
        "2 selected people",
        plan,
        confirm,
        2,
    );
    expect(attributes.title).toBe("Trash all 2 items of 2 selected people?");
    expect(attributes.message).toContain("2 selected people's groups");
    expect(attributes.message).toContain("counted once");
    expect(attributes.message).toContain(
        "including photos with other named people",
    );
    expect(confirm).not.toHaveBeenCalled();
    await attributes.continue!.action!();
    expect(confirm).toHaveBeenCalledOnce();
});
test("deduplicates group IDs and excludes unavailable or ineligible items without including unrelated photos", async () => {
    const plan = await preparePersonTrash({ fileIDs: [1, 1, 2, 3] });
    expect([...plan.fileIDs]).toEqual([1, 2]);
    expect(plan.excludedCount).toBe(1);
});
test("an empty or wholly ineligible group produces no batch", async () => {
    expect((await preparePersonTrash({ fileIDs: [] })).fileIDs.size).toBe(0);
    expect((await preparePersonTrash({ fileIDs: [3] })).fileIDs.size).toBe(0);
});
test("confirmation names the person and exact count and warns about mixed photos and filters", async () => {
    const confirm = vi.fn().mockResolvedValue(undefined);
    const attributes = personTrashConfirmation(
        "Logan",
        { fileIDs: new Set([1, 2]), excludedCount: 1 },
        confirm,
    );
    expect(attributes.title).toBe("Trash all 2 items of Logan?");
    expect(attributes.message).toContain("Are you sure?");
    expect(attributes.message).toContain(
        "including photos with other named people",
    );
    expect(attributes.message).toContain("filters active");
    expect(attributes.message).toContain("1 hidden, unavailable, or unowned");
    expect(confirm).not.toHaveBeenCalled();
    await attributes.continue!.action!();
    expect(confirm).toHaveBeenCalledOnce();
});
