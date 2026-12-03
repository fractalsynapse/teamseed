import { useState } from "preact/hooks";

export default function CopyCitation({ path }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setStatus("Citation copied.");
    } catch {
      setStatus("Open the exact edition and copy its address.");
    }
  }
  return <span class="inline"><button type="button" class="secondary" onClick={copy}>Copy citation</button>
    <span role="status" class="meta">{status}</span></span>;
}
