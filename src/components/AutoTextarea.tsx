"use client";

import { useEffect, useRef } from "react";

/** Textarea that grows with its content instead of scrolling internally —
 *  inner scrollbars trap page scrolling on touch devices. */
export default function AutoTextarea({
  value,
  onChange,
  className,
  rows = 3,
  placeholder,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  className?: string;
  rows?: number;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`${className ?? ""} resize-none overflow-hidden`}
    />
  );
}
