import { ensureLocalUser } from "ente-accounts/services/user";
import type { EnteFile } from "ente-media/file";
import { ensureMasterKeyFromSession } from "ente-new/photos/services/account-keys";
import {
    moveToTrash,
    savedNormalCollections,
} from "ente-new/photos/services/collection";
import { computeNormalCollectionFilesFromSaved } from "ente-new/photos/services/file";
import {
    isMLEnabled,
    isMLSupported,
    mlStatusSnapshot,
} from "ente-new/photos/services/ml";
import { savedFaceIndexes } from "ente-new/photos/services/ml/db";
import { reconstructPeopleState } from "ente-new/photos/services/ml/people";
import { pullUserEntities } from "ente-new/photos/services/user-entity";
import { facePreparation } from "./face-readiness";
import type { CleanupContext, CleanupStrategy } from "./types";

/** Dedupe album memberships and exclude hidden files and other owners. */
export const cleanupFiles = async (): Promise<EnteFile[]> => {
    const userID = ensureLocalUser().id;
    const [collections, files] = await Promise.all([
        savedNormalCollections(),
        computeNormalCollectionFilesFromSaved(userID),
    ]);
    const owned = new Set(
        collections.filter((c) => c.owner.id === userID).map((c) => c.id),
    );
    return [
        ...new Map(
            files
                .filter(
                    (f) => f.ownerID === userID && owned.has(f.collectionID),
                )
                .map((f) => [f.id, f]),
        ).values(),
    ];
};

export const loadCleanupContext = async (
    strategy: CleanupStrategy,
): Promise<CleanupContext> => {
    const files = await cleanupFiles();
    if (!strategy.needsFaces) return { files };
    const preparation = facePreparation(
        isMLEnabled() ? mlStatusSnapshot() : { phase: "disabled" },
        isMLSupported,
    );
    if (!preparation.ready) throw new Error(preparation.message);
    // Worker "done" can precede the background sync of named cgroups.
    // Await names explicitly so an empty local people store is not trusted.
    await pullUserEntities("cgroup", await ensureMasterKeyFromSession());
    const [faceIndexes, people] = await Promise.all([
        savedFaceIndexes(),
        reconstructPeopleState(),
    ]);
    return { files, faceIndexes, people };
};

/** Resolve confirmed IDs against current eligibility, never stale file objects. */
export const trashCleanupSelection = async (
    confirmedIDs: ReadonlySet<number>,
    refresh: () => Promise<void>,
) => {
    const files = (await cleanupFiles()).filter((f) => confirmedIDs.has(f.id));
    if (files.length !== confirmedIDs.size) {
        throw new Error(
            "Your library changed. Scan again and review the selection before moving photos to trash.",
        );
    }
    if (!files.length) return;
    try {
        await moveToTrash(files);
    } finally {
        // A batch may have succeeded even if a later request failed.
        await refresh();
    }
};
