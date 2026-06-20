"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

import { buttonClass, type ButtonSize, type ButtonVariant } from "@/src/lib/ui/classes";

export function PendingSubmitButton({
  className,
  disabled,
  label,
  pendingLabel,
  size = "md",
  variant = "primary",
}: {
  className?: string;
  disabled?: boolean;
  label: string;
  pendingLabel?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      aria-busy={pending}
      className={buttonClass(variant, size, className)}
      disabled={disabled || pending}
      type="submit"
    >
      {pending ? <Loader2 className="animate-spin" size={15} /> : null}
      {pending ? (pendingLabel ?? label) : label}
    </button>
  );
}
