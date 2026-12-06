import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/rethink-sans/500.css";
import "@fontsource/rethink-sans/600.css";
import "@fontsource/rethink-sans/700.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/hind-siliguri/600.css";
import "./styles.css";
import { loadSite, type Site } from "./data";
import { Landing } from "./Landing";
import { Story } from "./Story";
import { MePage } from "./MePage";

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}

function App() {
  const [site, setSite] = useState<Site | null>(null);
  const [err, setErr] = useState("");
  const hash = useHash();
  useEffect(() => { loadSite().then(setSite, (e) => setErr(String(e))); }, []);
  if (err) return <p style={{ padding: 24 }}>{err}</p>;
  if (!site) return <div className="stage"><div className="label" style={{ color: "#F6F4EE" }}>Loading SEC A…</div></div>;
  const story = hash.match(/^#\/story(?:\/(\d+))?/);
  if (story) return <Story key={story[1] ?? "class"} site={site} initialRoll={story[1] ?? null} />;
  const me = hash.match(/^#\/me\/(\d+)/);
  if (me) return <MePage site={site} roll={me[1]} />;
  return <Landing site={site} />;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
