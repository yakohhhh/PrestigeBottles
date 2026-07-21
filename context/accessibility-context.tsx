"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type AccessibilityMode = "normal" | "accessible";
export type FontSize = "normal" | "large" | "xlarge";

interface AccessibilityContextType {
  mode: AccessibilityMode;
  setMode: (mode: AccessibilityMode) => void;
  isAccessible: boolean;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
}

const AccessibilityContext = createContext<AccessibilityContextType>({
  mode: "normal",
  setMode: () => {},
  isAccessible: false,
  fontSize: "normal",
  setFontSize: () => {},
});

const STORAGE_KEY = "prestige-bottles-accessibility-mode";
const FONT_SIZE_KEY = "prestige-bottles-accessibility-fontsize";

export function AccessibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mode, setModeState] = useState<AccessibilityMode>("normal");
  const [fontSize, setFontSizeState] = useState<FontSize>("normal");

  // Hydrate persisted preferences on mount. localStorage is only available
  // client-side, so this must run in an effect rather than a lazy state
  // initializer: keeping the server render and the first client render on the
  // "normal" default avoids a hydration mismatch on the data-accessibility
  // attribute, then we sync to the stored value after mount.
  useEffect(() => {
    const storedMode = localStorage.getItem(STORAGE_KEY) as AccessibilityMode | null;
    const storedSize = localStorage.getItem(FONT_SIZE_KEY) as FontSize | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-time hydration from persisted storage
    if (storedMode === "accessible" || storedMode === "normal") setModeState(storedMode);
    if (storedSize === "normal" || storedSize === "large" || storedSize === "xlarge") {
      setFontSizeState(storedSize);
    }
  }, []);

  const setMode = (newMode: AccessibilityMode) => {
    setModeState(newMode);
    localStorage.setItem(STORAGE_KEY, newMode);
    // Reset font size to normal when switching back to classic mode
    if (newMode === "normal") {
      setFontSizeState("normal");
      localStorage.setItem(FONT_SIZE_KEY, "normal");
    }
  };

  const setFontSize = (size: FontSize) => {
    setFontSizeState(size);
    localStorage.setItem(FONT_SIZE_KEY, size);
  };

  return (
    <AccessibilityContext.Provider
      value={{ mode, setMode, isAccessible: mode === "accessible", fontSize, setFontSize }}
    >
      <div data-accessibility={mode} data-font-size={fontSize}>{children}</div>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}
