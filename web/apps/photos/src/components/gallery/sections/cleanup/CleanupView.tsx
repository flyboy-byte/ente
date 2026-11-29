import { trashFilesDialogAttributes } from "@/components/utils/dialog-attributes";
import { facePreparation } from "@/services/cleanup/face-readiness";
import {
    loadCleanupContext,
    trashCleanupSelection,
} from "@/services/cleanup/library";
import { cleanupStrategies } from "@/services/cleanup/strategies";
import type { CleanupResult } from "@/services/cleanup/types";
import {
    Alert,
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    LinearProgress,
    MenuItem,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import { EnteSwitch } from "ente-base/components/EnteSwitch";
import { useBaseContext } from "ente-base/context";
import { FileViewer } from "ente-gallery/components/viewer/FileViewer";
import { formattedByteSize } from "ente-gallery/utils/units";
import { fileFileName } from "ente-media/file-metadata";
import { ItemCard, PreviewItemTile } from "ente-new/photos/components/Tiles";
import { useMLStatusSnapshot } from "ente-new/photos/components/utils/use-snapshot";
import { isMLSupported } from "ente-new/photos/services/ml";
import { usePhotosAppContext } from "ente-new/photos/types/context";
import { useEffect, useRef, useState } from "react";

import { GallerySectionLayout } from "../../navigation/GallerySectionLayout";
import { usePhotosNavigation } from "../../navigation/PhotosNavigationContext";
import type { GallerySectionProps } from "../types";

export function CleanupSection({
    operations,
    presentation,
}: GallerySectionProps) {
    const { showCleanupView, showPeople } = usePhotosNavigation();
    return (
        <GallerySectionLayout presentation={presentation}>
            <CleanupView
                onRemoteFilesPull={operations.onRemoteFilesPull}
                onShowDuplicates={() => showCleanupView("duplicates")}
                onShowPeople={() => {
                    showPeople();
                }}
            />
        </GallerySectionLayout>
    );
}

const pageSize = 36;

export function CleanupView({
    onRemoteFilesPull,
    onShowDuplicates,
    onShowPeople,
}: {
    onRemoteFilesPull: () => Promise<void>;
    onShowDuplicates: () => void;
    onShowPeople: () => void;
}) {
    const { showMiniDialog } = useBaseContext();
    const { setIsFileViewerOpen } = usePhotosAppContext();
    const [strategyID, setStrategyID] = useState(cleanupStrategies[0]!.id);
    const strategy = cleanupStrategies.find((s) => s.id === strategyID)!;
    const [options, setOptions] = useState<Record<string, boolean>>(() =>
        Object.fromEntries(
            strategy.toggles?.map((toggle) => [toggle.id, toggle.initial]) ??
                [],
        ),
    );
    const mlStatus = useMLStatusSnapshot();
    const preparation = facePreparation(mlStatus, isMLSupported);
    const faceBlocked = !!strategy.needsFaces && !preparation.ready;
    const [threshold, setThreshold] = useState(
        strategy.threshold?.initial ?? 0,
    );
    const [result, setResult] = useState<CleanupResult>();
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    const working = useRef(false);
    const [error, setError] = useState<string>();
    const [notice, setNotice] = useState<string>();
    const [page, setPage] = useState(0);
    const [viewerIndex, setViewerIndex] = useState<number>();
    const candidates = result?.groups.flatMap((g) => g.candidates) ?? [];
    const visible = candidates.slice(page * pageSize, (page + 1) * pageSize);
    const selectedSize = candidates.reduce(
        (sum, c) =>
            sum + (selected.has(c.file.id) ? (c.file.info?.fileSize ?? 0) : 0),
        0,
    );
    const invalidThreshold =
        !!strategy.threshold &&
        (!Number.isFinite(threshold) ||
            threshold < strategy.threshold.min ||
            threshold > strategy.threshold.max);

    useEffect(() => () => setIsFileViewerOpen?.(false), [setIsFileViewerOpen]);
    useEffect(() => {
        if (faceBlocked && !busy) {
            setResult(undefined);
            setSelected(new Set());
            setPage(0);
        }
    }, [faceBlocked, busy]);

    const clearReview = () => {
        setResult(undefined);
        setSelected(new Set());
        setPage(0);
        setError(undefined);
        setNotice(undefined);
    };
    const scan = async () => {
        if (working.current || invalidThreshold || faceBlocked) return;
        working.current = true;
        setBusy(true);
        clearReview();
        try {
            const context = await loadCleanupContext(strategy);
            setResult(strategy.analyze(context, threshold, options));
        } catch (e) {
            setError(
                e instanceof Error
                    ? e.message
                    : "Could not scan your library. Try again.",
            );
        } finally {
            working.current = false;
            setBusy(false);
        }
    };
    const requestTrash = () => {
        const confirmedIDs = new Set(selected);
        showMiniDialog(
            trashFilesDialogAttributes(confirmedIDs.size, async () => {
                if (working.current) return;
                working.current = true;
                setBusy(true);
                setError(undefined);
                try {
                    await trashCleanupSelection(
                        confirmedIDs,
                        onRemoteFilesPull,
                    );
                    setResult(undefined);
                    setNotice(
                        `${confirmedIDs.size} items moved to trash. Scan again to continue reviewing.`,
                    );
                } catch (e) {
                    // Do not offer a stale selection after a partially successful batch.
                    setResult(undefined);
                    setError(
                        e instanceof Error
                            ? e.message
                            : "Could not finish moving items to trash. Refresh and scan again.",
                    );
                } finally {
                    setSelected(new Set());
                    working.current = false;
                    setBusy(false);
                }
            }),
        );
    };

    return (
        <Stack
            sx={{
                flex: 1,
                minHeight: 0,
                overflow: "auto",
                px: { xs: 2, md: 4 },
                pb: 3,
                gap: 2,
            }}
        >
            <Stack
                direction="row"
                sx={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 1,
                }}
            >
                <Box>
                    <Typography variant="h4">Cleanup studio</Typography>
                    <Typography color="text.secondary">
                        Find a group. Look closer. Choose what goes.
                    </Typography>
                </Box>
                <Button disabled={busy} onClick={onShowDuplicates}>
                    Exact duplicates
                </Button>
            </Stack>
            <Stack
                direction={{ xs: "column", md: "row" }}
                sx={{ gap: 2, alignItems: { md: "center" } }}
            >
                <TextField
                    select
                    label="Strategy"
                    value={strategyID}
                    slotProps={{
                        select: { renderValue: () => strategy.title },
                    }}
                    disabled={busy}
                    sx={{ minWidth: 220 }}
                    onChange={(e) => {
                        const next = cleanupStrategies.find(
                            (s) => s.id === e.target.value,
                        )!;
                        setStrategyID(next.id);
                        setThreshold(next.threshold?.initial ?? 0);
                        setOptions(
                            Object.fromEntries(
                                next.toggles?.map((toggle) => [
                                    toggle.id,
                                    toggle.initial,
                                ]) ?? [],
                            ),
                        );
                        clearReview();
                    }}
                >
                    {cleanupStrategies.map((s) => (
                        <MenuItem key={s.id} value={s.id}>
                            {s.title}
                        </MenuItem>
                    ))}
                </TextField>
                {strategy.threshold && (
                    <TextField
                        type="number"
                        label={strategy.threshold.label}
                        value={Number.isNaN(threshold) ? "" : threshold}
                        disabled={busy}
                        error={invalidThreshold}
                        onChange={(e) => {
                            setThreshold(
                                e.target.value === ""
                                    ? NaN
                                    : Number(e.target.value),
                            );
                            clearReview();
                        }}
                    />
                )}
                <Button
                    variant="contained"
                    disabled={busy || invalidThreshold || faceBlocked}
                    onClick={() => void scan()}
                >
                    Scan library
                </Button>
            </Stack>
            <Typography>{strategy.description}</Typography>
            {strategy.toggles?.map((toggle) => (
                <Box key={toggle.id}>
                    <FormControlLabel
                        disabled={busy}
                        label={toggle.label}
                        control={
                            <EnteSwitch
                                checked={options[toggle.id] ?? toggle.initial}
                                onChange={(_, checked) => {
                                    setOptions((previous) => ({
                                        ...previous,
                                        [toggle.id]: checked,
                                    }));
                                    clearReview();
                                }}
                            />
                        }
                    />
                    <Typography variant="small" color="text.secondary">
                        {toggle.description}
                    </Typography>
                </Box>
            ))}
            {strategy.needsFaces && (
                <Alert
                    severity={faceBlocked ? "warning" : "info"}
                    action={
                        <Button disabled={busy} onClick={onShowPeople}>
                            Open People
                        </Button>
                    }
                >
                    {preparation.message}
                </Alert>
            )}
            <Typography variant="small" color="text.secondary">
                Nothing is selected automatically. Moving items to trash affects
                your Ente library on all devices.
            </Typography>
            {busy && <LinearProgress aria-label="Processing cleanup" />}
            {error && <Alert severity="error">{error}</Alert>}
            {notice && <Alert severity="success">{notice}</Alert>}
            {result?.notes.map((note) => (
                <Alert key={note} severity="info">
                    {note}
                </Alert>
            ))}
            {result && !faceBlocked && (
                <>
                    <Stack
                        direction="row"
                        sx={{
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 2,
                            position: "sticky",
                            top: 0,
                            bgcolor: "background.default",
                            zIndex: 1,
                            py: 1,
                        }}
                    >
                        <Typography sx={{ flex: 1 }}>
                            {candidates.length} matches · {selected.size}{" "}
                            selected · {formattedByteSize(selectedSize)}
                        </Typography>
                        <Button
                            disabled={busy || !visible.length}
                            onClick={() =>
                                setSelected(
                                    (previous) =>
                                        new Set([
                                            ...previous,
                                            ...visible.map((c) => c.file.id),
                                        ]),
                                )
                            }
                        >
                            Select this page
                        </Button>
                        <Button
                            disabled={busy || !selected.size}
                            onClick={() => setSelected(new Set())}
                        >
                            Clear selection
                        </Button>
                        <Button
                            variant="contained"
                            color="critical"
                            disabled={busy || !selected.size}
                            onClick={requestTrash}
                        >
                            Review trash selection
                        </Button>
                    </Stack>
                    {!candidates.length && (
                        <Typography>
                            No matches in the scanned library.
                        </Typography>
                    )}
                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns:
                                "repeat(auto-fill, minmax(240px, 1fr))",
                            gap: 3,
                        }}
                    >
                        {visible.map((candidate, index) => (
                            <Stack
                                key={candidate.file.id}
                                sx={{ gap: 1, minWidth: 0 }}
                            >
                                <Button
                                    aria-label={`Open ${fileFileName(candidate.file)}`}
                                    disabled={busy}
                                    sx={{ p: 0 }}
                                    onClick={() => {
                                        setViewerIndex(page * pageSize + index);
                                        setIsFileViewerOpen?.(true);
                                    }}
                                >
                                    <ItemCard
                                        TileComponent={ReviewTile}
                                        coverFile={candidate.file}
                                    />
                                </Button>
                                <FormControlLabel
                                    disabled={busy}
                                    control={
                                        <Checkbox
                                            checked={selected.has(
                                                candidate.file.id,
                                            )}
                                            onChange={() =>
                                                setSelected((previous) => {
                                                    const next = new Set(
                                                        previous,
                                                    );
                                                    if (
                                                        next.has(
                                                            candidate.file.id,
                                                        )
                                                    )
                                                        next.delete(
                                                            candidate.file.id,
                                                        );
                                                    else
                                                        next.add(
                                                            candidate.file.id,
                                                        );
                                                    return next;
                                                })
                                            }
                                        />
                                    }
                                    label={
                                        <Typography
                                            sx={{ overflowWrap: "anywhere" }}
                                        >
                                            {fileFileName(candidate.file)}
                                        </Typography>
                                    }
                                />
                                <Typography
                                    variant="small"
                                    color="text.secondary"
                                >
                                    {candidate.reason}
                                </Typography>
                                {candidate.faceIDs && (
                                    <Stack
                                        direction="row"
                                        sx={{ gap: 0.5, flexWrap: "wrap" }}
                                        aria-label="Unnamed faces responsible for this match"
                                    >
                                        {candidate.faceIDs.map((faceID) => (
                                            <ItemCard
                                                key={faceID}
                                                TileComponent={PreviewItemTile}
                                                coverFile={candidate.file}
                                                coverFaceID={faceID}
                                            />
                                        ))}
                                    </Stack>
                                )}
                            </Stack>
                        ))}
                    </Box>
                    {candidates.length > pageSize && (
                        <Stack
                            direction="row"
                            sx={{ gap: 2, alignItems: "center" }}
                        >
                            <Button
                                disabled={busy || page === 0}
                                onClick={() => setPage(page - 1)}
                            >
                                Previous
                            </Button>
                            <Typography>
                                Page {page + 1} of{" "}
                                {Math.ceil(candidates.length / pageSize)}
                            </Typography>
                            <Button
                                disabled={
                                    busy ||
                                    (page + 1) * pageSize >= candidates.length
                                }
                                onClick={() => setPage(page + 1)}
                            >
                                Next
                            </Button>
                        </Stack>
                    )}
                </>
            )}
            <FileViewer
                open={viewerIndex !== undefined}
                files={candidates.map((c) => c.file)}
                initialIndex={viewerIndex ?? 0}
                onClose={() => {
                    setViewerIndex(undefined);
                    setIsFileViewerOpen?.(false);
                }}
                onVisualFeedback={() => {
                    /* This viewer is read-only. */
                }}
            />
        </Stack>
    );
}

const ReviewTile: React.FC<React.PropsWithChildren> = ({ children }) => (
    <Box
        sx={{
            width: "100%",
            height: 200,
            display: "flex",
            overflow: "hidden",
            borderRadius: 1,
            "& > img": { width: "100%", height: "100%", objectFit: "contain" },
        }}
    >
        {children}
    </Box>
);
