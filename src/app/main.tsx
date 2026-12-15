import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { sellerShowcase } from "../shared/showcase";
import { App } from "./App";
import { installPreloadRecovery } from "./preload-recovery";
import "../styles/main.css";

async function start() {
  if (import.meta.env.DEV_SCREENS && sellerShowcase)
    await (await import("../features/seller-showcase/runtime")).installShowcase();
  installPreloadRecovery();

  const root = document.getElementById("root");
  if (!root) throw new Error("Не найден корневой элемент приложения");

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
void start();
