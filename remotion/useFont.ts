import "@fontsource-variable/anybody/standard.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/800.css";
import { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender } from "remotion";

export const TEXT = "Inter, sans-serif";
export const WIDE = "'Anybody Variable', Inter, sans-serif";

/** Hold the frame until the fonts have every letter in this text, Yoruba ones included. */
export function useFont(text: string) {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    const letters = text || "a";
    Promise.all([document.fonts.load("800 80px Inter", letters), document.fonts.load("500 80px Inter", letters), document.fonts.load("800 80px 'Anybody Variable'", letters)])
      .then(() => continueRender(handle), cancelRender);
  }, [handle, text]);
}
