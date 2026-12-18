"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { type BackupImportResult, exportBackupFile, importBackupFile } from "@/lib/db/backupTransfer";
import { isTransferSupported } from "@/lib/db/sessionTransfer";
import { downloadBlob } from "@/lib/download";
import { restoreSettings } from "@/lib/settingsBackup";

type Progress = { done: number; total: number };
type ImportSummary = Extract<BackupImportResult, { ok: true }> & { restoredSettings: boolean };

const subscribeNothing = () => () => {};

export function BackupSection() {
  const t = useTranslations("settings.data");
  const toast = useToast();
  const { setTheme } = useTheme();
  // サーバーでは判定できないため対応している前提で描き、非対応のブラウザでだけ表示を切り替える
  const supported = useSyncExternalStore(subscribeNothing, isTransferSupported, () => true);
  const inputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState<Progress | null>(null);
  const [importing, setImporting] = useState<Progress | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const busy = exporting !== null || importing !== null;

  const handleExport = async () => {
    setResult(null);
    setExporting({ done: 0, total: 0 });
    try {
      const { blob, filename } = await exportBackupFile((done, total) => setExporting({ done, total }));
      downloadBlob(blob, filename);
    } catch {
      toast.error(t("export.failed"));
    } finally {
      setExporting(null);
    }
  };

  const handleImport = async (file: File) => {
    setResult(null);
    setImporting({ done: 0, total: 0 });
    const imported = await importBackupFile(file, (done, total) => setImporting({ done, total }));
    setImporting(null);
    if (!imported.ok) {
      toast.error(t(`import.errors.${imported.reason}`));
      return;
    }

    const restoredSettings = imported.settings !== null && Object.keys(imported.settings).length > 0;
    if (imported.settings && restoredSettings) restoreSettings(imported.settings, setTheme);
    setResult({ ...imported, restoredSettings });
  };

  const resultLines = (summary: ImportSummary): string[] => {
    const lines = [t("import.result.imported", { count: summary.imported })];
    if (summary.skipped > 0) lines.push(t("import.result.skipped", { count: summary.skipped }));
    if (summary.invalid > 0) lines.push(t("import.result.invalid", { count: summary.invalid }));
    if (summary.stopped) lines.push(t(`import.result.${summary.stopped}`));
    if (summary.restoredSettings) lines.push(t("import.result.settings"));
    return lines;
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{t("title")}</h2>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
      {supported ? (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void handleExport()} disabled={busy} className="min-h-11 px-5 text-sm">
              {exporting
                ? exporting.total > 0
                  ? t("export.exportingProgress", exporting)
                  : t("export.exporting")
                : t("export.button")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="min-h-11 px-5 text-sm"
            >
              {importing
                ? importing.total > 0
                  ? t("import.importingProgress", importing)
                  : t("import.importing")
                : t("import.button")}
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".gz,application/gzip,application/x-gzip"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleImport(file);
              }}
            />
          </div>
          {result && (
            <p role="status" className="mt-2 text-sm">
              {resultLines(result).join(" ")}
            </p>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm">{t("unsupported")}</p>
      )}
    </section>
  );
}
