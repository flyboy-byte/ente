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
): Promise<PersonTrashPlan> => preparePeopleTrash([person]);

export const isUnnamedPerson = (person: Pick<Person, "name">) => {
    const name = person.name?.trim();
    return !name || name === "(hidden)" || name === "(ignored)";
};

export const selectedUnnamedPeople = (
    people: Person[],
    selectedIDs: ReadonlySet<string>,
) =>
    people.filter(
        (person) => selectedIDs.has(person.id) && isUnnamedPerson(person),
    );

/** A shared photo is one item even when several selected people appear in it. */
export const preparePeopleTrash = async (
    people: Pick<Person, "fileIDs">[],
): Promise<PersonTrashPlan> => {
    const requested = new Set(people.flatMap((person) => person.fileIDs));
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
    personCount = 1,
): MiniDialogAttributes => ({
    dismissOnRouteChange: true,
    kind: "warning",
    title: `Trash all ${plan.fileIDs.size} items of ${personName}?`,
    message: `Are you sure? This moves all ${plan.fileIDs.size} eligible items in ${personCount === 1 ? "this person's group" : `these ${personCount} selected people's groups`} to Ente trash on all devices, including photos with other named people. It applies to ${personCount === 1 ? "the whole group" : "every selected person's whole group"}, even if you have filters active.${personCount > 1 ? " Photos shared by multiple selected people are counted once." : ""}${plan.excludedCount ? ` ${plan.excludedCount} hidden, unavailable, or unowned items are excluded.` : ""}`,
    continue: {
        text: "Move all to trash",
        color: "critical",
        action: onConfirm,
    },
});
