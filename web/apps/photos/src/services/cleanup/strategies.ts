import { fileFileName } from "ente-media/file-metadata";
import { FileType } from "ente-media/file-type";
import type { CleanupStrategy } from "./types";

export const unnamedFaces: CleanupStrategy = {
    id: "unnamed-faces",
    title: "Unnamed faces",
    description:
        "Find photos with unnamed faces. Choose whether photos with named people are included.",
    needsFaces: true,
    toggles: [
        {
            id: "protectNamedPeople",
            label: "Keep photos with named people out of results",
            description:
                "On: only show photos whose detected faces are all unnamed. Off: also show photos with both named and unnamed faces. Change this setting, then scan again.",
            initial: true,
        },
    ],
    analyze: ({ files, faceIndexes, people }, _threshold, options = {}) => {
        const protectNamedPeople = options.protectNamedPeople ?? true;
        if (!faceIndexes || !people?.personByFaceID) {
            throw new Error(
                "Face data is unavailable. Enable machine learning and let Ente index your library, then scan again.",
            );
        }
        const byID = new Map(files.map((file) => [file.id, file]));
        const indexed = new Set(faceIndexes.map(({ fileID }) => fileID));
        const photos = files.filter((f) => isPhoto(f.metadata.fileType));
        const indexedPhotos = photos.filter((f) => indexed.has(f.id)).length;
        if (photos.length && !indexedPhotos) {
            throw new Error(
                "No face data is loaded for your photos yet. Open People and let Ente finish preparing this app's face index, then scan again. This is not a no-matches result.",
            );
        }
        const candidates = faceIndexes.flatMap(({ fileID, faces }) => {
            const file = byID.get(fileID);
            if (!file || !isPhoto(file.metadata.fileType)) return [];
            const unnamed = faces.filter(({ faceID }) => {
                const person = people.personByFaceID.get(faceID);
                if (
                    person?.type === "cgroup" &&
                    person.cgroup.data.rejectedFaceIDs.includes(faceID)
                )
                    return true;
                const name = person?.name?.trim();
                return !name || name === "(hidden)" || name === "(ignored)";
            });
            if (!unnamed.length) return [];
            if (protectNamedPeople && unnamed.length < faces.length) return [];
            return [
                {
                    file,
                    reason: `${unnamed.length} of ${faces.length} detected faces have no saved name.${protectNamedPeople ? " No named faces were detected." : ""}`,
                    faceIDs: unnamed.map(({ faceID }) => faceID),
                },
            ];
        });
        return {
            groups: [
                { id: "unnamed", title: "Review unnamed faces", candidates },
            ],
            notes: [
                `${indexedPhotos} of ${photos.length} photos have a local face index. Photos without an index are not classified. ${protectNamedPeople ? "Photos with any detected named face are excluded." : "Photos with both named and unnamed faces are included."}`,
            ],
        };
    },
};

export const screenshots: CleanupStrategy = {
    id: "screenshots",
    title: "Screenshots",
    description: "Find likely screenshots by their original filenames.",
    analyze: ({ files }) => ({
        groups: [
            {
                id: "screenshots",
                title: "Likely screenshots",
                candidates: files
                    .filter(
                        (file) =>
                            file.metadata.fileType === FileType.image &&
                            /^(screenshot|screen[ _-]?shot|screen[ _-]?capture|screencapture)([ _.-]|$)/i.test(
                                file.metadata.title,
                            ),
                    )
                    .map((file) => ({
                        file,
                        reason: `Original filename “${file.metadata.title}” looks like a screenshot.`,
                    })),
            },
        ],
        notes: [
            "Filename matching is a suggestion. Renamed screenshots may be missed.",
        ],
    }),
};

export const largeVideos: CleanupStrategy = {
    id: "large-videos",
    title: "Large videos",
    description: "Review videos taking up the most space.",
    threshold: {
        label: "Minimum size (MB)",
        initial: 100,
        min: 1,
        max: 100000,
    },
    analyze: ({ files }, minimumMB) => ({
        groups: [
            {
                id: "videos",
                title: "Largest videos first",
                candidates: files
                    .filter(
                        (file) =>
                            file.metadata.fileType === FileType.video &&
                            (file.info?.fileSize ?? 0) >=
                                minimumMB * 1024 * 1024,
                    )
                    .sort((a, b) => b.info!.fileSize! - a.info!.fileSize!)
                    .map((file) => ({
                        file,
                        reason: `${fileFileName(file)} is at least ${minimumMB} MB.`,
                    })),
            },
        ],
        notes: ["Videos without a known file size are omitted."],
    }),
};

/** Add a strategy here; loading, review, selection and trash stay shared. */
export const cleanupStrategies: CleanupStrategy[] = [
    unnamedFaces,
    screenshots,
    largeVideos,
];

const isPhoto = (fileType: number) =>
    fileType === FileType.image || fileType === FileType.livePhoto;
