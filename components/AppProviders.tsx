"use client";

import type { ReactNode } from "react";
import { AppProvider } from "@/lib/store";
import { AppGate } from "./AppGate";
import { ToastProvider } from "./ToastProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AppProvider>
        <AppGate>{children}</AppGate>
      </AppProvider>
    </ToastProvider>
  );
}
