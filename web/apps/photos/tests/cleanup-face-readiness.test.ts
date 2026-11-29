import { expect, test } from "vitest";
import { facePreparation } from "../src/services/cleanup/face-readiness";

test("missing status, disabled ML, and browser mode explain why scanning is blocked", () => {
    const checking = facePreparation(undefined, true);
    expect(checking.ready).toBe(false);
    expect(checking.message).toContain("Checking face data");
    expect(facePreparation({ phase: "disabled" }, true).message).toContain(
        "Open People",
    );
    expect(facePreparation(undefined, false).message).toContain("desktop app");
});
test.each(["scheduled", "fetching", "indexing", "clustering"] as const)(
    "%s shows live progress, not readiness",
    (phase) => {
        const state = facePreparation(
            { phase, nSyncedFiles: 200, nTotalFiles: 3344 },
            true,
        );
        expect(state.ready).toBe(false);
        expect(state.message).toContain("200 of 3344");
    },
);
test("only completed preparation permits scanning; a failed completion stays blocked", () => {
    expect(
        facePreparation(
            { phase: "done", nSyncedFiles: 3344, nTotalFiles: 3344 },
            true,
        ).ready,
    ).toBe(true);
    expect(
        facePreparation(
            {
                phase: "done",
                phaseFailed: true,
                nSyncedFiles: 0,
                nTotalFiles: 3344,
            },
            true,
        ).ready,
    ).toBe(false);
});
