import type { EnteFile } from "ente-media/file";
import type { LocalFaceIndex } from "ente-new/photos/services/ml/face";
import type { PeopleState } from "ente-new/photos/services/ml/people";
import { describe, expect, test } from "vitest";
import {
    largeVideos,
    screenshots,
    unnamedFaces,
} from "../src/services/cleanup/strategies";

const photo = (id: number, title = "photo.jpg", fileType = 0, size?: number) =>
    ({
        id,
        metadata: { title, fileType },
        info: { fileSize: size },
    }) as EnteFile;

describe("cleanup strategies", () => {
    test.each([undefined, true, false])(
        "named-person protection is %s (default on)",
        (protectNamedPeople) => {
            const context = {
                files: [photo(1), photo(2), photo(3)],
                faceIndexes: [
                    {
                        fileID: 1,
                        faces: [{ faceID: "1_named" }, { faceID: "1_unknown" }],
                    },
                    { fileID: 2, faces: [{ faceID: "2_unknown" }] },
                    { fileID: 3, faces: [{ faceID: "3_named" }] },
                ] as LocalFaceIndex[],
                people: {
                    personByFaceID: new Map([
                        ["1_named", { name: "Logan" }],
                        ["3_named", { name: "Friend" }],
                    ]),
                } as PeopleState,
            };
            const options =
                protectNamedPeople === undefined
                    ? undefined
                    : { protectNamedPeople };
            const result = unnamedFaces.analyze(context, 0, options);
            expect(result.groups[0]!.candidates.map((c) => c.file.id)).toEqual(
                protectNamedPeople === false ? [1, 2] : [2],
            );
            expect(result.notes[0]).toContain(
                protectNamedPeople === false
                    ? "both named and unnamed"
                    : "named face are excluded",
            );
        },
    );
    test("zero indexed photos is unavailable data, not a successful empty result", () => {
        expect(() =>
            unnamedFaces.analyze(
                {
                    files: [photo(1)],
                    faceIndexes: [],
                    people: { personByFaceID: new Map() } as PeopleState,
                },
                0,
            ),
        ).toThrow("No face data is loaded");
    });
    test("an indexed photo with no faces really can have no matches", () => {
        const result = unnamedFaces.analyze(
            {
                files: [photo(1)],
                faceIndexes: [
                    { fileID: 1, faces: [] },
                ] as unknown as LocalFaceIndex[],
                people: { personByFaceID: new Map() } as PeopleState,
            },
            0,
        );
        expect(result.groups[0]!.candidates).toEqual([]);
    });
    test("a rejected named assignment is unnamed, including Live Photos", () => {
        const people = {
            personByFaceID: new Map([
                [
                    "1_a",
                    {
                        type: "cgroup",
                        name: "Logan",
                        cgroup: { data: { rejectedFaceIDs: ["1_a"] } },
                    },
                ],
            ]),
        } as unknown as PeopleState;
        const result = unnamedFaces.analyze(
            {
                files: [photo(1, "live.heic", 2)],
                faceIndexes: [
                    { fileID: 1, faces: [{ faceID: "1_a" }] },
                ] as LocalFaceIndex[],
                people,
            },
            0,
        );
        expect(result.groups[0]!.candidates.map((c) => c.file.id)).toEqual([1]);
    });
    test("includes a mixed named/unnamed photo; ignores named-only and unindexed photos", () => {
        const faceIndexes = [
            { fileID: 1, faces: [{ faceID: "1_a" }, { faceID: "1_b" }] },
            { fileID: 2, faces: [{ faceID: "2_a" }] },
            { fileID: 4, faces: [] },
            { fileID: 99, faces: [{ faceID: "99_a" }] },
        ] as LocalFaceIndex[];
        const people = {
            personByFaceID: new Map([
                ["1_a", { name: "Logan" }],
                ["2_a", { name: "Logan" }],
            ]),
        } as PeopleState;
        const result = unnamedFaces.analyze(
            {
                files: [photo(1), photo(2), photo(3), photo(4)],
                faceIndexes,
                people,
            },
            0,
            { protectNamedPeople: false },
        );
        expect(result.groups[0]!.candidates.map((c) => c.file.id)).toEqual([1]);
        expect(result.groups[0]!.candidates[0]!.faceIDs).toEqual(["1_b"]);
        expect(result.notes[0]).toContain("3 of 4");
    });
    test.each([undefined, "", "  ", "(hidden)", "(ignored)"])(
        "treats %s as unnamed",
        (name) => {
            const context = {
                files: [photo(1)],
                faceIndexes: [
                    { fileID: 1, faces: [{ faceID: "1_a" }] },
                ] as LocalFaceIndex[],
                people: {
                    personByFaceID: new Map([["1_a", { name }]]),
                } as PeopleState,
            };
            expect(
                unnamedFaces.analyze(context, 0).groups[0]!.candidates,
            ).toHaveLength(1);
        },
    );
    test("missing face data is an explicit error, not an empty successful scan", () => {
        expect(() => unnamedFaces.analyze({ files: [photo(1)] }, 0)).toThrow(
            "unavailable",
        );
    });
    test("screenshots use original filename and omit videos", () => {
        const files = [
            photo(1, "Screenshot_2026.png"),
            photo(2, "Screen Shot 2026.png"),
            photo(3, "holiday.png"),
            photo(4, "Screenshot_2026.mp4", 1),
        ];
        expect(
            screenshots
                .analyze({ files }, 0)
                .groups[0]!.candidates.map((c) => c.file.id),
        ).toEqual([1, 2]);
    });
    test("large videos respect threshold, skip unknown sizes and sort largest first", () => {
        const mb = 1024 * 1024;
        const files = [
            photo(1, "a.mp4", 1, 100 * mb),
            photo(2, "b.mp4", 1, 200 * mb),
            photo(3, "c.mp4", 1),
            photo(4, "d.jpg", 0, 300 * mb),
            photo(5, "e.mp4", 1, 99 * mb),
        ];
        expect(
            largeVideos
                .analyze({ files }, 100)
                .groups[0]!.candidates.map((c) => c.file.id),
        ).toEqual([2, 1]);
    });
});
