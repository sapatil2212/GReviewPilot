"use client";
/**
 * Small shared UI pieces for the Review Hub dashboard pages.
 */
import { useEffect, type ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"my-auto w-full rounded-2xl bg-white shadow-xl " + (wide ? "max-w-3xl" : "max-w-xl")}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  reason,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
  reason?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={"rounded-xl border p-3 " + (disabled ? "border-slate-100 bg-slate-50" : "border-slate-200 bg-white")}>
      <div className="flex items-center justify-between gap-3">
        <span className={"text-sm font-medium " + (disabled ? "text-slate-400" : "text-slate-800")}>{label}</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked && !disabled}
          aria-label={label}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={
            "relative h-6 w-11 shrink-0 rounded-full transition disabled:cursor-not-allowed " +
            (checked && !disabled ? "bg-blue-600" : "bg-slate-300")
          }
        >
          <span
            className={
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all " +
              (checked && !disabled ? "left-[22px]" : "left-0.5")
            }
          />
        </button>
      </div>
      {disabled && reason && <p className="mt-1.5 text-xs text-amber-700">{reason}</p>}
      {children}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border border-red-100 bg-red-50 p-8 text-center">
      <AlertTriangle className="h-6 w-6 text-red-500" />
      <p className="mt-2 text-sm font-medium text-red-800">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
          Try again
        </button>
      )}
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
      ))}
    </div>
  );
}

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className, ...rest } = props;
  return (
    <button
      {...rest}
      className={
        "inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 " +
        (className ?? "")
      }
    />
  );
}

export function GhostButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className, ...rest } = props;
  return (
    <button
      {...rest}
      className={
        "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 " +
        (className ?? "")
      }
    />
  );
}