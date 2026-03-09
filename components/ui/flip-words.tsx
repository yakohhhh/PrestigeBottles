"use client";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const FlipWords = ({
  words,
  duration = 3000,
  className,
}: {
  words: string[];
  duration?: number;
  className?: string;
}) => {
  const [wordIndex, setWordIndex] = useState(0);
  const [displayText, setDisplayText] = useState(words[0]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [maxWidth, setMaxWidth] = useState<number | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const measureRef = useRef<HTMLSpanElement>(null);

  const typeSpeed = 60;
  const deleteSpeed = 40;

  // Measure the widest word on mount to lock the container width
  useLayoutEffect(() => {
    if (!measureRef.current) return;
    const el = measureRef.current;
    let widest = 0;
    const original = el.textContent;
    for (const word of words) {
      el.textContent = word;
      widest = Math.max(widest, el.offsetWidth);
    }
    el.textContent = original;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMaxWidth(widest);
  }, [words]);

  useEffect(() => {
    const currentFullWord = words[wordIndex];

    if (!isDeleting && displayText === currentFullWord) {
      timeoutRef.current = setTimeout(() => {
        setIsDeleting(true);
      }, duration);
      return;
    }

    if (isDeleting && displayText === "") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsDeleting(false);
      setWordIndex((prev) => (prev + 1) % words.length);
      return;
    }

    const speed = isDeleting ? deleteSpeed : typeSpeed;

    timeoutRef.current = setTimeout(() => {
      if (isDeleting) {
        setDisplayText((prev) => prev.slice(0, -1));
      } else {
        setDisplayText(currentFullWord.slice(0, displayText.length + 1));
      }
    }, speed);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [displayText, isDeleting, wordIndex, words, duration]);

  return (
    <span
      className={cn("inline-block text-left align-bottom", className)}
      style={{ width: maxWidth ? `${maxWidth + 4}px` : undefined }}
    >
      {/* Hidden measurement span */}
      <span
        ref={measureRef}
        className="invisible absolute whitespace-nowrap pointer-events-none"
        aria-hidden="true"
      >
        {words[0]}
      </span>
      {/* Visible typed text */}
      {displayText}
      <span className="inline-block w-[2px] h-[0.7em] bg-current ml-0.5 align-baseline animate-blink" />
    </span>
  );
};
