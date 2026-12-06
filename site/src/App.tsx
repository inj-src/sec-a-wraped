import { useEffect, useState } from "react";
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

/**
 * The whole site is one React island; routes are hash-based so any static host works:
 * #/story, #/story/<slide>, #/story/<roll>, #/story/<roll>/<slide>, #/me/<roll>.
 */
export default function App() {
  const [site, setSite] = useState<Site | null>(null);
  const [err, setErr] = useState("");
  const hash = useHash();
  useEffect(() => { loadSite().then(setSite, (e) => setErr(String(e))); }, []);
  if (err) return <p style={{ padding: 24 }}>{err}</p>;
  if (!site) return <div className="stage"><div className="label" style={{ color: "#F6F4EE" }}>Loading SEC A…</div></div>;
  const story = hash.match(/^#\/story(?:\/(\d+))?(?:\/([\w-]+))?/);
  if (story) return <Story key={story[1] ?? "class"} site={site} initialRoll={story[1] ?? null} initialSlide={story[2] ?? null} />;
  const me = hash.match(/^#\/me\/(\d+)/);
  if (me) return <MePage key={me[1]} site={site} roll={me[1]} />;
  return <Landing site={site} />;
}

