import { app } from "electron/main";
import path from "node:path";

// The development launcher opts into its own local session and face indexes.
// Run before imports that construct electron-store instances.
if (process.env.ENTEI_PROFILE === "1") {
    app.setName("Entei Photos");
    app.setPath("userData", path.join(app.getPath("appData"), "entei-photos"));
}
