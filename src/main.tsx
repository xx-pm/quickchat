import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { windowLabel } from "./lib/events";
import { MainWindow } from "./main/MainWindow";
import { Panel } from "./panel/Panel";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");

// One bundle, two windows (spec 8.1): the window label decides what renders.
createRoot(root).render(<StrictMode>{windowLabel() === "panel" ? <Panel /> : <MainWindow />}</StrictMode>);
