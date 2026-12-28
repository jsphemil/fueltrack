"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { ThemeSelect } from "@/components/ThemeToggle";
import { Field, Notice, Page, PageHeader } from "@/components/ui";
import { apiRequest } from "@/lib/api";
import { clearFuelCache, useFuel } from "@/lib/fuel-context";
import { DOCUMENT_LEADS, isDefaultPreferences, type DocumentLead, type FillEntry, type Preferences } from "@/lib/preferences";
import { supabase } from "@/lib/supabase";
import { cardClass, choiceClass, dangerButtonClass, inputClass, mutedTextClass, primaryButtonClass, secondaryButtonClass, successTextClass, switchClass } from "@/lib/ui";
import { MAX_LOW_FUEL_KM, parseLowFuelInput, parseProfileInput, PROFILE_NAME_MAX_LENGTH } from "@/lib/validation";

const HOME_TILES: Array<{ key: keyof Preferences & `show${string}`; label: string }> = [
  { key: "showLastFill", label: "Last fill" },
  { key: "showReserveRange", label: "Range on reserve" },
  { key: "showRecentMileage", label: "Average mileage" },
  { key: "showLifetime", label: "Lifetime mileage" },
];

type ImportResult = {
  summary: { entries: number; duplicates: number; vehicles: Array<{ name: string; isNew: boolean; entries: number }>; errorCount: number };
  errors: Array<{ line: number; error: string }>;
  imported: boolean;
};

function ImportPreview({ result, busy, onConfirm, onCancel }: { result: ImportResult; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { summary, errors } = result;
  const skipped = summary.duplicates > 0 ? `${summary.duplicates} already in your account, skipped.` : null;

  if (errors.length > 0) {
    return (
      <div className="mt-4 space-y-2">
        <Notice tone="danger" action={<button type="button" onClick={onCancel} className={secondaryButtonClass}>Close</button>}>
          Nothing was imported. Fix {summary.errorCount === 1 ? "this line" : `these ${summary.errorCount} lines`} in the file and try again.
        </Notice>
        <ul className="tabular space-y-1 text-sm text-subtle">
          {errors.map((item, index) => (
            <li key={index}>{item.line > 0 ? `Line ${item.line}: ` : ""}{item.error}</li>
          ))}
          {summary.errorCount > errors.length ? <li>...and {summary.errorCount - errors.length} more.</li> : null}
        </ul>
      </div>
    );
  }

  if (summary.entries === 0) {
    return (
      <div className="mt-4">
        <Notice action={<button type="button" onClick={onCancel} className={secondaryButtonClass}>Close</button>}>
          Nothing new to import. {skipped}
        </Notice>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-alert border border-border p-4 text-sm">
      <p className="font-semibold text-foreground">Ready to import {summary.entries} {summary.entries === 1 ? "entry" : "entries"}</p>
      <ul className="tabular mt-2 space-y-1 text-subtle">
        {summary.vehicles.filter((vehicle) => vehicle.entries > 0).map((vehicle) => (
          <li key={vehicle.name}>
            {vehicle.name}: {vehicle.entries} {vehicle.entries === 1 ? "entry" : "entries"}{vehicle.isNew ? " (new vehicle)" : ""}
          </li>
        ))}
      </ul>
      {skipped ? <p className={`mt-2 ${mutedTextClass}`}>{skipped}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={onConfirm} className={primaryButtonClass}>{busy ? "Importing..." : "Import"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={secondaryButtonClass}>Cancel</button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { me, refresh, preferences, savePreferences } = useFuel();
  const [name, setName] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameValue = name ?? me?.name ?? "";
  const [lowFuel, setLowFuel] = useState<string | null>(null);
  const [reminderMessage, setReminderMessage] = useState("");
  const [importCsv, setImportCsv] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const lowFuelValue = lowFuel ?? (me?.lowFuelKm != null ? String(me.lowFuelKm) : "30");

  async function saveReminder(lowFuelKm: string | null) {
    const parsed = parseLowFuelInput({ lowFuelKm });
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.value.lowFuelKm !== null) {
      if (!("Notification" in window)) return setError("This browser can't show notifications.");
      if ((await Notification.requestPermission()) !== "granted") {
        return setError("Notifications are blocked. Allow them for FuelTrack in your phone or browser settings.");
      }
    }
    const result = await apiRequest("/api/me", { method: "PATCH", body: parsed.value });
    if (!result.ok) return setError(result.error);
    setError("");
    setLowFuel(null);
    setReminderMessage(parsed.value.lowFuelKm === null ? "Reminder turned off." : "Reminder saved.");
    await refresh();
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseProfileInput({ name: nameValue });
    if (!parsed.ok) return setError(parsed.error);
    const result = await apiRequest("/api/me", { method: "PATCH", body: parsed.value });
    if (!result.ok) return setError(result.error);
    setError("");
    setMessage("Name saved.");
    await refresh();
  }

  async function changePreferences(patch: Partial<Preferences> | null) {
    setError(await savePreferences(patch));
  }

  async function exportCsv() {
    setError("");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return setError("Please sign in again.");
    const response = await fetch("/api/export", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!response?.ok) return setError("Couldn't export. Check your connection.");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `fueltrack-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Preview first (confirm: false), then import the same text once the user confirms.
  async function runImport(csv: string, confirm: boolean) {
    setError("");
    setImportMessage("");
    setImporting(true);
    const result = await apiRequest<ImportResult>("/api/import", { method: "POST", body: { csv, confirm } });
    setImporting(false);
    if (!result.ok) return setError(result.error);
    if (result.data.imported) {
      const { entries, vehicles } = result.data.summary;
      setImportCsv(null);
      setImportResult(null);
      setImportMessage(
        `Imported ${entries} ${entries === 1 ? "entry" : "entries"}.` +
          (vehicles.some((vehicle) => vehicle.isNew && vehicle.entries > 0) ? " Set the type and tank size of new vehicles in Vehicles." : "")
      );
      await refresh();
      return;
    }
    setImportCsv(csv);
    setImportResult(result.data);
  }

  async function chooseImportFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_000_000) return setError("The file is too large (2 MB at most).");
    await runImport(await file.text(), false);
  }

  function cancelImport() {
    setImportCsv(null);
    setImportResult(null);
  }

  async function deleteAll() {
    const typed = window.prompt('This permanently deletes your vehicles and every entry. Type DELETE to confirm.');
    if (typed !== "DELETE") return;
    setBusy(true);
    const result = await apiRequest("/api/me", { method: "DELETE" });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    clearFuelCache();
    await refresh();
    router.replace("/onboarding");
  }

  async function deleteAccount() {
    const typed = window.prompt("This permanently deletes your account: your sign-in, vehicles and every entry. It cannot be undone. Type DELETE to confirm.");
    if (typed !== "DELETE") return;
    setBusy(true);
    const result = await apiRequest("/api/account", { method: "DELETE" });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    clearFuelCache();
    // The session no longer exists on the server, so only clear it on this device.
    await supabase.auth.signOut({ scope: "local" });
    router.replace("/login?deleted=1");
  }

  async function signOut() {
    clearFuelCache();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <Page>
      <PageHeader title="Settings" subtitle={me?.email ?? undefined} />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <div className="space-y-4 lg:columns-2 lg:gap-4 [&>section]:break-inside-avoid">
      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Profile</h2>
        <form onSubmit={saveName} className="mt-4 flex gap-2" noValidate>
          <div className="flex-1">
            <Field label="Name">
              <input value={nameValue} maxLength={PROFILE_NAME_MAX_LENGTH} onChange={(event) => { setName(event.target.value); setMessage(""); }} className={inputClass} autoComplete="name" />
            </Field>
          </div>
          <button type="submit" className={`${primaryButtonClass} self-end`}>Save</button>
        </form>
        {message ? <p className={`mt-2 ${successTextClass}`}>{message}</p> : null}
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Low-fuel reminder</h2>
        <p className={`mt-2 ${mutedTextClass}`}>
          {me?.lowFuelKm != null ? `On: notifies when about ${me.lowFuelKm} km are left to reserve.` : "Off."} Checked when you open the app, once per tank on this phone. Allowing notifications here also turns on oil change reminders.
        </p>
        <form onSubmit={(event) => { event.preventDefault(); void saveReminder(lowFuelValue); }} className="mt-4 flex gap-2" noValidate>
          <div className="flex-1">
            <Field label="Remind me at (km to reserve)">
              <input value={lowFuelValue} inputMode="numeric" min={1} max={MAX_LOW_FUEL_KM} onChange={(event) => { setLowFuel(event.target.value); setReminderMessage(""); }} className={inputClass} />
            </Field>
          </div>
          <button type="submit" className={`${primaryButtonClass} self-end`}>{me?.lowFuelKm != null ? "Save" : "Turn on"}</button>
          {me?.lowFuelKm != null ? (
            <button type="button" onClick={() => void saveReminder(null)} className={`${secondaryButtonClass} self-end`}>Turn off</button>
          ) : null}
        </form>
        {reminderMessage ? <p className={`mt-2 ${successTextClass}`}>{reminderMessage}</p> : null}
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Home and reminders</h2>
        <p className={`mt-2 ${mutedTextClass}`}>Saved to your account, so it follows you to other devices.</p>
        <fieldset className="mt-4">
          <legend className="mb-2 block text-sm font-medium text-subtle">Show on Home</legend>
          <div className="space-y-1">
            {HOME_TILES.map((tile) => (
              <label key={tile.key} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-base font-medium text-foreground">
                {tile.label}
                <input
                  type="checkbox"
                  role="switch"
                  checked={preferences[tile.key]}
                  onChange={(event) => void changePreferences({ [tile.key]: event.target.checked })}
                  className="peer sr-only"
                />
                <span className={switchClass} aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-5">
          <fieldset className="mb-5">
            <legend className="mb-2 block text-sm font-medium text-subtle">Add fuel starts from</legend>
            <div className="flex flex-wrap gap-2">
              {([["amount", "Amount (₹)"], ["litres", "Litres"]] as Array<[FillEntry, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={preferences.fillEntry === value}
                  onClick={() => void changePreferences({ fillEntry: value })}
                  className={choiceClass(preferences.fillEntry === value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className={`mt-1.5 ${mutedTextClass}`}>The other one is calculated from the price per litre.</p>
          </fieldset>
          <Field label="Remind me about documents">
            <select value={preferences.documentLead} onChange={(event) => void changePreferences({ documentLead: event.target.value as DocumentLead })} className={inputClass}>
              {(Object.keys(DOCUMENT_LEADS) as DocumentLead[]).map((key) => (
                <option key={key} value={key}>{DOCUMENT_LEADS[key].label}</option>
              ))}
            </select>
          </Field>
        </div>
        <button
          type="button"
          disabled={isDefaultPreferences(preferences)}
          onClick={() => void changePreferences(null)}
          className={`${secondaryButtonClass} mt-5`}
        >
          Reset to defaults
        </button>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Guide</h2>
        <p className={`mt-2 ${mutedTextClass}`}>How the estimates work and how to keep them accurate.</p>
        <Link href="/guide" className={`${secondaryButtonClass} mt-4`}>Read the guide</Link>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Appearance</h2>
        <div className="mt-4"><ThemeSelect /></div>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Install on your phone</h2>
        <p className={`mt-2 ${mutedTextClass}`}>
          In Chrome, open the menu and choose <strong>Add to Home screen</strong> (Safari: Share → Add to Home Screen).
          Then long-press the FuelTrack icon for the <strong>On reserve</strong> shortcut.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-foreground">Your data</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void exportCsv()} className={secondaryButtonClass}>Export CSV</button>
          <label className={`${secondaryButtonClass} cursor-pointer`}>
            {importing && !importResult ? "Reading..." : "Import CSV"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={importing}
              onChange={(event) => {
                void chooseImportFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>Sign out</button>
        </div>
        {importMessage ? <p className={`mt-3 ${successTextClass}`}>{importMessage}</p> : null}
        {importResult ? <ImportPreview result={importResult} busy={importing} onConfirm={() => importCsv && void runImport(importCsv, true)} onCancel={cancelImport} /> : null}
        <div className="mt-6 border-t border-border pt-5">
          <p className={mutedTextClass}>Delete all vehicles and entries. Your login stays.</p>
          <button type="button" disabled={busy} onClick={() => void deleteAll()} className={`${dangerButtonClass} mt-3`}>
            {busy ? "Deleting..." : "Delete all data"}
          </button>
        </div>
        <div className="mt-6 border-t border-border pt-5">
          <p className={mutedTextClass}>Delete your account: your sign-in, vehicles and every entry, for good.</p>
          <button type="button" disabled={busy} onClick={() => void deleteAccount()} className={`${dangerButtonClass} mt-3`}>
            {busy ? "Deleting..." : "Delete account"}
          </button>
        </div>
        <p className={`mt-5 ${mutedTextClass}`}>
          What we store and who can see it: <Link href="/privacy" className="underline">Privacy policy</Link>
          {" · "}
          <Link href="/about" className="underline">About</Link>
        </p>
      </section>
      </div>
    </Page>
  );
}
