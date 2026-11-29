import type { MiniDialogAttributes } from "ente-base/components/MiniDialog";
import type { Person } from "ente-new/photos/services/ml/people";
import { cleanupFiles } from "./library";

export interface PersonTrashPlan {
    fileIDs: ReadonlySet<number>;
    excludedCount: number;
}

/** Use the entire reviewed person group, never its currently filtered gallery. */
export const preparePersonTrash = async (
    person: Pick<Person, "fileIDs">,
): Promise<PersonTrashPlan> => {
    const requested = new Set(person.fileIDs);
    const files = await cleanupFiles();
    const fileIDs = new Set(
        files.filter((file) => requested.has(file.id)).map((file) => file.id),
    );
    return { fileIDs, excludedCount: requested.size - fileIDs.size };
};

export const personTrashConfirmation = (
    personName: string,
    plan: PersonTrashPlan,
    onConfirm: () => Promise<void>,
): MiniDialogAttributes => ({
    dismissOnRouteChange: true,
    kind: "warning",
    title: `Trash all ${plan.fileIDs.size} items of ${personName}?`,
    message: `Are you sure? This moves all ${plan.fileIDs.size} eligible items in this person's group to Ente trash on all devices, including photos with other named people. It applies to the whole group, even if you have filters active.${plan.excludedCount ? ` ${plan.excludedCount} hidden, unavailable, or unowned items are excluded.` : ""}`,
    continue: {
        text: "Move all to trash",
        color: "critical",
        action: onConfirm,
    },
});
