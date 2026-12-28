import { useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => {
  addEventListener("hashchange", changed);
  return () => removeEventListener("hashchange", changed);
};

/** The open project's id, or an empty string for the library. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash.slice(1));
export const openProject = (id: string) => void (location.hash = id);
export const openLibrary = () => void (location.hash = "");
