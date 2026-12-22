import { useEffect, useRef } from "react";
import { mountInAppBar } from "../inAppBrowser/bar";

/** The "open in your browser" bar for people who came from Instagram and similar apps. */
export function InAppBrowserBar() {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hostRef.current) return;
    return mountInAppBar(hostRef.current, { surface: "app" });
  }, []);
  return <div ref={hostRef} />;
}
