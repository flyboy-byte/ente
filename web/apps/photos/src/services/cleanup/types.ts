import type { EnteFile } from "ente-media/file";
import type { LocalFaceIndex } from "ente-new/photos/services/ml/face";
import type { PeopleState } from "ente-new/photos/services/ml/people";

/** Strategies can inspect a snapshot, but cannot mutate the library. */
export interface CleanupContext {
    files: EnteFile[];
    faceIndexes?: LocalFaceIndex[];
    people?: PeopleState;
}

export interface CleanupCandidate {
    file: EnteFile;
    reason: string;
    /** Faces responsible for a match, for inspection beside the full photo. */
    faceIDs?: string[];
}

export interface CleanupGroup {
    id: string;
    title: string;
    candidates: CleanupCandidate[];
}

export interface CleanupResult {
    groups: CleanupGroup[];
    notes: string[];
}

export interface CleanupStrategy {
    id: string;
    title: string;
    description: string;
    needsFaces?: boolean;
    toggles?: {
        id: string;
        label: string;
        description: string;
        initial: boolean;
    }[];
    threshold?: { label: string; initial: number; min: number; max: number };
    analyze: (
        context: CleanupContext,
        threshold: number,
        options?: Readonly<Record<string, boolean>>,
    ) => CleanupResult;
}
