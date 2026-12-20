"use client";
import { useFormStatus } from "react-dom";

/** Submit button that shows a working label while its form is sending. */
export function SubmitButton({
  children,
  pendingText,
  className,
  disabled,
  title,
}: {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={`${className ?? ""} disabled:cursor-not-allowed disabled:opacity-60`} disabled={disabled || pending} aria-busy={pending} title={title}>
      {pending ? pendingText : children}
    </button>
  );
}
