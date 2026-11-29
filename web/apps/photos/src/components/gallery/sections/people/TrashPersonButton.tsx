import { trashCleanupSelection } from "@/services/cleanup/library";
import {
    personTrashConfirmation,
    preparePeopleTrash,
} from "@/services/cleanup/person-trash";
import { Button } from "@mui/material";
import { useBaseContext } from "ente-base/context";
import type { Person } from "ente-new/photos/services/ml/people";
import { useRef, useState } from "react";
import { usePhotosNavigation } from "../../navigation/PhotosNavigationContext";

export function TrashPersonButton({
    person,
    onRemoteFilesPull,
}: {
    person: Person;
    onRemoteFilesPull: () => Promise<void>;
}) {
    const { backToPeople } = usePhotosNavigation();
    return (
        <TrashPeopleButton
            people={[person]}
            onRemoteFilesPull={onRemoteFilesPull}
            onCompleted={backToPeople}
            label="Trash all photos of this person"
        />
    );
}

export function TrashPeopleButton({
    people,
    onRemoteFilesPull,
    onCompleted,
    onBusyChange,
    label,
}: {
    people: Person[];
    onRemoteFilesPull: () => Promise<void>;
    onCompleted: () => void;
    onBusyChange?: (busy: boolean) => void;
    label: string;
}) {
    const { showMiniDialog, onGenericError } = useBaseContext();
    const working = useRef(false);
    const [busy, setBusy] = useState(false);

    const requestTrash = async () => {
        if (working.current || !people.length) return;
        working.current = true;
        setBusy(true);
        onBusyChange?.(true);
        try {
            const plan = await preparePeopleTrash(people);
            if (!plan.fileIDs.size) {
                showMiniDialog({
                    title: "No items you can trash",
                    message:
                        "The selected people have no eligible items in your visible library. Hidden, unavailable, and other people's items are excluded.",
                    cancel: "OK",
                });
                return;
            }
            const name =
                people.length === 1 ? people[0]!.name?.trim() : undefined;
            const displayName =
                name && name !== "(hidden)" && name !== "(ignored)"
                    ? name
                    : people.length === 1
                      ? "this person"
                      : `${people.length} selected people`;
            showMiniDialog(
                personTrashConfirmation(
                    displayName,
                    plan,
                    async () => {
                        if (working.current) return;
                        working.current = true;
                        setBusy(true);
                        onBusyChange?.(true);
                        try {
                            await trashCleanupSelection(
                                plan.fileIDs,
                                onRemoteFilesPull,
                            );
                            onCompleted();
                        } finally {
                            working.current = false;
                            setBusy(false);
                            onBusyChange?.(false);
                        }
                    },
                    people.length,
                ),
            );
        } catch (error) {
            onGenericError(error);
        } finally {
            working.current = false;
            setBusy(false);
            onBusyChange?.(false);
        }
    };

    return (
        <Button
            color="critical"
            disabled={busy || !people.length}
            onClick={() => void requestTrash()}
        >
            {label}
        </Button>
    );
}
