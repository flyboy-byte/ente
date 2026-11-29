import { trashCleanupSelection } from "@/services/cleanup/library";
import {
    personTrashConfirmation,
    preparePersonTrash,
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
    const { showMiniDialog, onGenericError } = useBaseContext();
    const { backToPeople } = usePhotosNavigation();
    const working = useRef(false);
    const [busy, setBusy] = useState(false);

    const requestTrash = async () => {
        if (working.current) return;
        working.current = true;
        setBusy(true);
        try {
            const plan = await preparePersonTrash(person);
            if (!plan.fileIDs.size) {
                showMiniDialog({
                    title: "No items you can trash",
                    message:
                        "This person has no eligible items in your visible library. Hidden, unavailable, and other people's items are excluded.",
                    cancel: "OK",
                });
                return;
            }
            const name = person.name?.trim();
            const displayName =
                name && name !== "(hidden)" && name !== "(ignored)"
                    ? name
                    : "this person";
            showMiniDialog(
                personTrashConfirmation(displayName, plan, async () => {
                    if (working.current) return;
                    working.current = true;
                    setBusy(true);
                    try {
                        await trashCleanupSelection(
                            plan.fileIDs,
                            onRemoteFilesPull,
                        );
                        backToPeople();
                    } finally {
                        working.current = false;
                        setBusy(false);
                    }
                }),
            );
        } catch (error) {
            onGenericError(error);
        } finally {
            working.current = false;
            setBusy(false);
        }
    };

    return (
        <Button
            color="critical"
            disabled={busy}
            onClick={() => void requestTrash()}
        >
            Trash all photos of this person
        </Button>
    );
}
