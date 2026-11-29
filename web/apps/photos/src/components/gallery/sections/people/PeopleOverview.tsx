import {
    isUnnamedPerson,
    selectedUnnamedPeople,
} from "@/services/cleanup/person-trash";
import { sortPeople, type PeopleSortBy } from "@/utils/people-sort";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import {
    Box,
    Button,
    Skeleton,
    Stack,
    Typography,
    styled,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import { ItemCard } from "ente-new/photos/components/Tiles";
import { UnstyledButton } from "ente-new/photos/components/UnstyledButton";
import { thumbnailGridPadding } from "ente-new/photos/components/utils/thumbnail-grid-layout";
import type { Person } from "ente-new/photos/services/ml/people";
import { t } from "i18next";
import { useMemo, useState } from "react";
import AutoSizer from "react-virtualized-auto-sizer";
import { VariableSizeList, type ListChildComponentProps } from "react-window";
import { PeopleEmptyState } from "../..";
import { usePhotosNavigation } from "../../navigation/PhotosNavigationContext";
import { TrashPeopleButton } from "./TrashPersonButton";

export const PeopleOverview = ({
    people,
    allPeople,
    peopleSortBy,
    isFirstLoad,
    onRemoteFilesPull,
}: {
    people: Person[];
    allPeople: Person[];
    peopleSortBy: PeopleSortBy;
    isFirstLoad: boolean;
    onRemoteFilesPull: () => Promise<void>;
}) => {
    const { selectPerson: onSelectPerson } = usePhotosNavigation();
    const mobile = useMediaQuery(useTheme().breakpoints.down("md"));
    const [showingAllPeople, setShowingAllPeople] = useState(false);
    const [selecting, setSelecting] = useState(false);
    const [selectedIDs, setSelectedIDs] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const sortedPeople = useMemo(
        () => sortPeople(people, peopleSortBy),
        [people, peopleSortBy],
    );
    const extraPeople = useMemo(() => {
        const visiblePersonIDs = new Set(people.map(({ id }) => id));
        return sortPeople(
            allPeople.filter(
                (person) =>
                    !visiblePersonIDs.has(person.id) &&
                    !(person.type == "cgroup" && person.isHidden),
            ),
            peopleSortBy,
        );
    }, [allPeople, people, peopleSortBy]);
    const primaryPeople = people.length ? sortedPeople : extraPeople;
    const showMoreFacesButton = people.length > 0 && extraPeople.length > 0;
    const expandedPeople =
        showMoreFacesButton && showingAllPeople ? extraPeople : [];
    const availablePeople = [
        ...primaryPeople,
        ...(people.length ? extraPeople : []),
    ];
    const selectedPeople = selectedUnnamedPeople(availablePeople, selectedIDs);
    const activeSelectedIDs = new Set(
        selectedPeople.map((person) => person.id),
    );
    const finishSelection = () => {
        setSelecting(false);
        setSelectedIDs(new Set());
    };
    const handlePersonClick = (id: string) => {
        if (busy) return;
        if (!selecting) {
            onSelectPerson(id);
            return;
        }
        const person = availablePeople.find((p) => p.id === id);
        if (!person || !isUnnamedPerson(person)) return;
        setSelectedIDs((previous) => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    return (
        <Stack
            sx={{
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                px: `${thumbnailGridPadding}px`,
                gap: "24px",
                "--people-tile-size": { xs: "96px", md: "140px" },
                "--people-portrait-size": { xs: "80px", md: "120px" },
                "--people-column-gap": { xs: "12px", md: "22px" },
                "--people-row-height": { xs: "150px", md: "190px" },
            }}
        >
            <Stack
                direction="row"
                sx={{
                    alignItems: "center",
                    justifyContent: "space-between",
                    minHeight: 54,
                    flexShrink: 0,
                    gap: 2,
                    flexWrap: "wrap",
                }}
            >
                <Stack sx={{ gap: "2px" }}>
                    <Typography
                        component="h1"
                        sx={{
                            fontFamily: '"Outfit Variable", Outfit, sans-serif',
                            fontSize: 24,
                            fontWeight: 600,
                            lineHeight: "32px",
                        }}
                    >
                        {t("people")}
                    </Typography>
                    <Typography
                        role={isFirstLoad ? "status" : undefined}
                        sx={{
                            color: "text.muted",
                            fontSize: 14,
                            fontWeight: 500,
                            lineHeight: "18px",
                        }}
                    >
                        {isFirstLoad
                            ? t("initial_load_delay_warning")
                            : t("people_count", {
                                  count: primaryPeople.length,
                              })}
                    </Typography>
                </Stack>
                <Button
                    disabled={
                        busy ||
                        isFirstLoad ||
                        (!selecting && !availablePeople.some(isUnnamedPerson))
                    }
                    onClick={() => {
                        if (selecting) finishSelection();
                        else setSelecting(true);
                    }}
                >
                    {selecting ? "Cancel selection" : "Select unnamed people"}
                </Button>
            </Stack>
            {selecting && (
                <Stack sx={{ gap: 1 }}>
                    <Typography variant="small">
                        Select faces to trash their whole photo groups,
                        including photos with other named people.
                    </Typography>
                    <Stack
                        direction="row"
                        sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}
                    >
                        <Typography role="status">
                            {selectedPeople.length} unnamed people selected
                        </Typography>
                        <Button
                            disabled={busy}
                            onClick={() =>
                                setSelectedIDs(
                                    new Set([
                                        ...activeSelectedIDs,
                                        ...[...primaryPeople, ...expandedPeople]
                                            .filter(isUnnamedPerson)
                                            .map((person) => person.id),
                                    ]),
                                )
                            }
                        >
                            Select all listed
                        </Button>
                        <Button
                            disabled={busy || !selectedPeople.length}
                            onClick={() => setSelectedIDs(new Set())}
                        >
                            Clear selection
                        </Button>
                        <TrashPeopleButton
                            people={selectedPeople}
                            onRemoteFilesPull={onRemoteFilesPull}
                            onCompleted={finishSelection}
                            onBusyChange={setBusy}
                            label="Trash photos of selected people"
                        />
                    </Stack>
                </Stack>
            )}
            {isFirstLoad ? (
                <PeopleLoadingGrid />
            ) : primaryPeople.length ? (
                <Box sx={{ flex: 1, minHeight: 0 }}>
                    <AutoSizer>
                        {({ width, height }) => {
                            const tileWidth = mobile ? 96 : 140;
                            const gap = mobile ? 12 : 22;
                            const columns = Math.max(
                                1,
                                Math.floor(
                                    (width - 16 + gap) / (tileWidth + gap),
                                ),
                            );
                            const primaryRowCount = Math.ceil(
                                primaryPeople.length / columns,
                            );
                            const items: PeopleListItem[] = [];
                            const addPeopleRows = (people: Person[]) => {
                                for (
                                    let index = 0;
                                    index < people.length;
                                    index += columns
                                ) {
                                    items.push({
                                        type: "people",
                                        people: people.slice(
                                            index,
                                            index + columns,
                                        ),
                                    });
                                }
                            };
                            addPeopleRows(primaryPeople);
                            if (showMoreFacesButton) {
                                items.push({ type: "showMore" });
                                if (showingAllPeople) {
                                    items.push({
                                        type: "header",
                                        count: expandedPeople.length,
                                    });
                                    addPeopleRows(expandedPeople);
                                }
                            }
                            return (
                                <VariableSizeList
                                    key={`${columns}-${mobile}-${primaryRowCount}-${showMoreFacesButton}`}
                                    width={width}
                                    height={height}
                                    style={{ scrollbarGutter: "stable" }}
                                    itemCount={items.length}
                                    estimatedItemSize={mobile ? 150 : 190}
                                    itemSize={(index) =>
                                        items[index]?.type != "people"
                                            ? 88
                                            : mobile
                                              ? 150
                                              : 190
                                    }
                                    itemKey={(index) => {
                                        const item = items[index]!;
                                        return item.type != "people"
                                            ? item.type
                                            : item.people[0]!.id;
                                    }}
                                    overscanCount={1}
                                    itemData={{
                                        items,
                                        columns,
                                        onSelectPerson: handlePersonClick,
                                        selecting,
                                        selectedIDs: activeSelectedIDs,
                                        busy,
                                        showingAllPeople,
                                        onToggleShowingAllPeople: () =>
                                            setShowingAllPeople(
                                                (value) => !value,
                                            ),
                                    }}
                                >
                                    {PeopleRow}
                                </VariableSizeList>
                            );
                        }}
                    </AutoSizer>
                </Box>
            ) : (
                <PeopleEmptyState />
            )}
        </Stack>
    );
};

const PeopleLoadingGrid = () => (
    <Box
        aria-hidden
        sx={{
            display: "grid",
            gridTemplateColumns:
                "repeat(auto-fill, minmax(var(--people-tile-size), 1fr))",
            gridAutoRows: "var(--people-row-height)",
            columnGap: "var(--people-column-gap)",
            justifyItems: "center",
            overflow: "hidden",
            "@media (prefers-reduced-motion: reduce)": {
                "& .MuiSkeleton-root": { animation: "none" },
            },
        }}
    >
        {Array.from({ length: 12 }, (_, index) => (
            <Stack key={index} sx={{ alignItems: "center", gap: 1 }}>
                <Skeleton
                    variant="circular"
                    width="var(--people-portrait-size)"
                    height="var(--people-portrait-size)"
                />
                <Skeleton variant="rounded" width={56} height={12} />
                <Skeleton variant="rounded" width={36} height={8} />
            </Stack>
        ))}
    </Box>
);

type PeopleListItem =
    | { type: "people"; people: Person[] }
    | { type: "showMore" }
    | { type: "header"; count: number };

const PeopleRow = ({
    data,
    index,
    style,
}: ListChildComponentProps<{
    items: PeopleListItem[];
    columns: number;
    onSelectPerson: (id: string) => void;
    showingAllPeople: boolean;
    onToggleShowingAllPeople: () => void;
    selecting: boolean;
    selectedIDs: ReadonlySet<string>;
    busy: boolean;
}>) => {
    const item = data.items[index]!;
    if (item.type == "header") {
        return (
            <Stack
                style={style}
                sx={{
                    justifyContent: "center",
                    borderTop: "1px solid",
                    borderColor: "stroke.faint",
                    gap: "2px",
                }}
            >
                <Typography
                    component="h2"
                    sx={{
                        fontFamily: '"Outfit Variable", Outfit, sans-serif',
                        fontSize: 20,
                        fontWeight: 600,
                        lineHeight: "26px",
                    }}
                >
                    {t("more_faces")}
                </Typography>
                <Typography
                    sx={{
                        color: "text.muted",
                        fontSize: 14,
                        lineHeight: "18px",
                    }}
                >
                    {t("people_count", { count: item.count })}
                </Typography>
            </Stack>
        );
    }
    if (item.type == "showMore") {
        return (
            <Box
                style={style}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    py: 2,
                    gap: 2,
                }}
            >
                <Button
                    variant="text"
                    onClick={data.onToggleShowingAllPeople}
                    aria-expanded={data.showingAllPeople}
                    startIcon={
                        data.showingAllPeople ? (
                            <ExpandLessIcon />
                        ) : (
                            <ExpandMoreIcon />
                        )
                    }
                    sx={{
                        flexShrink: 0,
                        color: "text.muted",
                        bgcolor: "transparent",
                        px: 1,
                        fontSize: 14,
                        fontWeight: 500,
                        "&:hover": {
                            color: "text.base",
                            bgcolor: "transparent",
                        },
                    }}
                >
                    {data.showingAllPeople
                        ? t("show_less_faces")
                        : t("show_more_faces")}
                </Button>
            </Box>
        );
    }
    return (
        <div
            style={{
                ...style,
                display: "grid",
                gridTemplateColumns: `repeat(${data.columns}, minmax(0, 1fr))`,
                columnGap: "var(--people-column-gap)",
                justifyItems: "center",
                alignItems: "start",
            }}
        >
            {item.people.map((person) => (
                <PersonButton
                    key={person.id}
                    onClick={() => data.onSelectPerson(person.id)}
                    disabled={
                        data.busy ||
                        (data.selecting && !isUnnamedPerson(person))
                    }
                    aria-pressed={
                        data.selecting && isUnnamedPerson(person)
                            ? data.selectedIDs.has(person.id)
                            : undefined
                    }
                    aria-label={
                        data.selecting
                            ? `Select ${person.name || "unnamed person"}, ${person.fileIDs.length} photos`
                            : undefined
                    }
                    sx={
                        data.selecting && !isUnnamedPerson(person)
                            ? { opacity: 0.4 }
                            : undefined
                    }
                >
                    <Box sx={{ position: "relative" }}>
                        <ItemCard
                            TileComponent={Portrait}
                            coverFile={person.displayFaceFile}
                            coverFaceID={person.displayFaceID}
                        />
                        {data.selecting && isUnnamedPerson(person) && (
                            <Box
                                aria-hidden
                                sx={{
                                    position: "absolute",
                                    right: -2,
                                    top: 0,
                                    bgcolor: "background.paper",
                                    borderRadius: "50%",
                                    display: "flex",
                                }}
                            >
                                {data.selectedIDs.has(person.id) ? (
                                    <CheckCircleIcon
                                        sx={{ color: "accent.main" }}
                                    />
                                ) : (
                                    <RadioButtonUncheckedIcon />
                                )}
                            </Box>
                        )}
                    </Box>
                    <Typography
                        component="span"
                        sx={{
                            fontSize: 14,
                            fontWeight: 500,
                            lineHeight: "20px",
                            width: "100%",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {person.name || t("unnamed_person")}
                    </Typography>
                    <Typography
                        component="span"
                        sx={{
                            mt: "-6px",
                            fontSize: 12,
                            fontWeight: 500,
                            lineHeight: "16px",
                            color: "text.muted",
                        }}
                    >
                        {t("people_photo_count", {
                            count: person.fileIDs.length,
                        })}
                    </Typography>
                </PersonButton>
            ))}
        </div>
    );
};

const PersonButton = styled(UnstyledButton)({
    width: "var(--people-tile-size)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
    color: "inherit",
    borderRadius: 12,
    "&:hover": { opacity: 0.86 },
});

const Portrait = styled("div")({
    width: "var(--people-portrait-size)",
    height: "var(--people-portrait-size)",
    flexShrink: 0,
    borderRadius: "50%",
    overflow: "hidden",
    position: "relative",
    "& > img": { width: "100%", height: "100%", objectFit: "cover" },
});
