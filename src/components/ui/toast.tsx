"use client";

import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { Check } from "lucide-react";

// One quiet word at the bottom. Saved. Then it goes.

type Ctx = { say: (text: string) => void };
const ToastCtx = React.createContext<Ctx>({ say: () => {} });

export function useToast() {
  return React.useContext(ToastCtx);
}

export function Toaster({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<{ id: number; text: string }[]>([]);
  const say = React.useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, text }]);
  }, []);
  return (
    <ToastCtx.Provider value={{ say }}>
      <ToastPrimitive.Provider duration={1800} swipeDirection="down">
        {children}
        {items.map((t) => (
          <ToastPrimitive.Root
            key={t.id}
            onOpenChange={(o) => { if (!o) setItems((xs) => xs.filter((x) => x.id !== t.id)); }}
            className="toast flex items-center gap-2 rounded-full bg-ink text-paper px-4 py-2.5 text-sm font-medium shadow-lg"
          >
            <Check className="h-4 w-4 text-accent-soft" aria-hidden />
            <ToastPrimitive.Title>{t.text}</ToastPrimitive.Title>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 outline-none" />
      </ToastPrimitive.Provider>
    </ToastCtx.Provider>
  );
}
