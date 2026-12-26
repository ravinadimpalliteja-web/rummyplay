/* "Download my data" (Play Store data access): everything Supabase keeps for this account (export_my_data), plus this
   device's game settings, as one JSON file. In the Android app the file is written to the cache and handed to the
   share menu (save to Files or Drive, or send it); on the website it downloads. */
import { Capacitor } from "@capacitor/core";
import { loadSupabase } from "../lib/supabase";

export type MyDataFile = { name: string; text: string; size: number };

/** Builds the file. Resolves to null when the server can't be reached. */
export async function buildMyData(): Promise<MyDataFile | null> {
  const c = await loadSupabase().catch(() => null); if (!c) return null;
  const { data, error } = await c.rpc("export_my_data");
  if (error || !data) return null;
  const device: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if ((k.startsWith("rc-") || k.startsWith("ekah")) && !/token|pass|lastroom/i.test(k)) device[k] = (localStorage.getItem(k) ?? "").slice(0, 4000);
    }
  } catch { /* storage off */ }
  const day = new Date(), pad = (n: number) => String(n).padStart(2, "0");
  const name = `ambaro-data-${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}.json`;
  const text = JSON.stringify({ about: "Your Ambaro data: your account on our server and this device's game settings.", server: data, this_device: device }, null, 2);
  return { name, text, size: new Blob([text]).size };
}

/** Saves or shares the file. Resolves to "shared", "downloaded", "copied" or "failed". */
export async function saveMyData(f: MyDataFile): Promise<"shared" | "downloaded" | "copied" | "failed"> {
  const native = (() => { try { return Capacitor.isNativePlatform(); } catch { return false; } })();
  if (native && Capacitor.isPluginAvailable("Filesystem") && Capacitor.isPluginAvailable("Share")) {
    try {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
      const w = await Filesystem.writeFile({ path: f.name, data: f.text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: "Your Ambaro data", files: [w.uri], dialogTitle: "Save or share your data" });
      return "shared";
    } catch (e) {
      if (String((e as Error)?.message ?? e).toLowerCase().includes("cancel")) return "shared";
    }
  }
  if (!native) {
    try {
      const url = URL.createObjectURL(new Blob([f.text], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return "downloaded";
    } catch { /* fall through */ }
  }
  try { await navigator.clipboard.writeText(f.text); return "copied"; } catch { return "failed"; }
}
