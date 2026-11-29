import type { MLStatus } from "ente-new/photos/services/ml";

/** Indexing must finish before unnamed faces can be compared with saved people. */
export const facePreparation = (
    status: MLStatus | undefined,
    supported: boolean,
) => {
    if (!supported)
        return {
            ready: false,
            message:
                "Face cleanup is available in the desktop app. Open the Linux app to continue.",
        };
    if (!status)
        return {
            ready: false,
            message:
                "Checking face data. This app has its own local face index.",
        };
    if (status.phase === "disabled")
        return {
            ready: false,
            message:
                "Face recognition is off. Open People to enable it, then let Ente prepare your face data.",
        };
    if (status.phaseFailed)
        return {
            ready: false,
            message:
                "Ente could not finish preparing face data. Open People or Machine learning settings to check indexing before scanning.",
        };
    const progress = `${status.nSyncedFiles} of ${status.nTotalFiles} library items processed.`;
    if (status.phase !== "done")
        return {
            ready: false,
            message:
                status.phase === "clustering"
                    ? `Ente is grouping faces and preparing saved people. ${progress} Scan when preparation finishes.`
                    : `Face data is still loading. ${progress} Keep this app open; Ente loads existing face indexes or processes photos as needed.`,
        };
    return {
        ready: true,
        message:
            "Face preparation finished. Scan library to compare detected faces with your saved person names.",
    };
};
