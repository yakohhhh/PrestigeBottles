"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type AccessibilityMode = "normal" | "accessible";

interface AccessibilityContextType {
  mode: AccessibilityMode;
  setMode: (mode: AccessibilityMode) => void;
  isAccessible: boolean;
}

const AccessibilityContext = createContext<AccessibilityContextType>({
  mode: "normal",
  setMode: () => {},
  isAccessible: false,
});

const STORAGE_KEY = "prestige-bottles-accessibility-mode";

export function AccessibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mode, setModeState] = useState<AccessibilityMode>("normal");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as AccessibilityMode | null;
    if (stored === "accessible" || stored === "normal") {
      setModeState(stored);
    }
  }, []);

  const setMode = (newMode: AccessibilityMode) => {
    setModeState(newMode);
    localStorage.setItem(STORAGE_KEY, newMode);
  };

  return (
    <AccessibilityContext.Provider
      value={{ mode, setMode, isAccessible: mode === "accessible" }}
    >
      <div data-accessibility={mode}>{children}</div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
