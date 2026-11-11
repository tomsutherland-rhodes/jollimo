"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: "sm" | "md" | "wide";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = "hidden";
      // showModal focuses the first focusable thing, which here is the close button. The first field is the
      // thing the person came for.
      const first = dialog.querySelector<HTMLElement>("input, textarea, select");
      (first ?? dialog.querySelector<HTMLElement>(".modal-card"))?.focus();
    }
    if (!open && dialog.open) dialog.close();
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      document.body.style.overflow = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const widthClass = size === "sm" ? "modal-sm" : size === "wide" ? "modal-wide" : "";

  return (
    <dialog
      ref={ref}
      className={`modal ${widthClass}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClick={(event) => { if (event.target === ref.current) ref.current?.close(); }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button type="button" className="icon-btn icon-btn-sm" onClick={() => ref.current?.close()} aria-label="Close dialog">
            <X className="icon" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  );
}
