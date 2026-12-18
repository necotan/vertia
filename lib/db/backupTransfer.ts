import { type BackupSettings, collectSettings, parseBackupSettings } from "@/lib/settingsBackup";
import { db } from "./schema";
import {
  addParsedSession,
  buildSessionFile,
  FILE_FORMAT as SESSION_FILE_FORMAT,
  formatFileDate,
  isTransferSupported,
  type ParsedSessionFile,
  parseSessionFile,
} from "./sessionTransfer";

const BACKUP_FORMAT = "vertia-backup";
const BACKUP_VERSION = 1;
const SUPPORTED_BACKUP_VERSIONS: readonly number[] = [1];

interface BackupHeader {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  sessionCount: number;
  settings: BackupSettings;
}

export type BackupProgress = (done: number, total: number) => void;

/**
 * stopped: 途中で止まった理由。それまでに取り込んだ分は残る
 * - corrupt: ファイルの途中から読めなかった
 * - writeFailed: 書き込みに失敗した (容量不足など)
 */
export type BackupImportResult =
  | {
      ok: true;
      imported: number;
      skipped: number;
      invalid: number;
      stopped: "corrupt" | "writeFailed" | null;
      /** 単体のセッションファイルを読んだ場合は null */
      settings: BackupSettings | null;
    }
  | { ok: false; reason: "unsupported" | "invalid" };

/**
 * 記録が多いと全体を1つの JSON 文字列にできないため、1行目にヘッダー、2行目以降に1セッションずつ書く NDJSON にし、
 * 1セッション分ずつ組み立てて圧縮する
 */
export async function exportBackupFile(onProgress?: BackupProgress): Promise<{ blob: Blob; filename: string }> {
  const ids = await db.sessions.orderBy("startedAt").primaryKeys();
  const header: BackupHeader = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    sessionCount: ids.length,
    settings: collectSettings(),
  };

  onProgress?.(0, ids.length);
  const encoder = new TextEncoder();
  let next = -1;
  const lines = new ReadableStream<BufferSource>({
    async pull(controller) {
      if (next < 0) {
        controller.enqueue(encoder.encode(`${JSON.stringify(header)}\n`));
        next = 0;
        return;
      }
      if (next >= ids.length) {
        controller.close();
        return;
      }
      const file = await buildSessionFile(ids[next]);
      controller.enqueue(encoder.encode(`${JSON.stringify(file)}\n`));
      next++;
      onProgress?.(next, ids.length);
    },
  });

  const blob = await new Response(lines.pipeThrough(new CompressionStream("gzip"))).blob();
  return {
    blob: new Blob([blob], { type: "application/gzip" }),
    filename: `vertia-backup-${formatFileDate(header.exportedAt)}.json.gz`,
  };
}

/** バックアップファイルのほか、単体のセッションファイル (改行を含まない1行の JSON) も読める。設定の反映は呼び出し側で行う */
export async function importBackupFile(file: File, onProgress?: BackupProgress): Promise<BackupImportResult> {
  if (!isTransferSupported()) return { ok: false, reason: "unsupported" };

  const lines = readLines(file.stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()));
  try {
    let first: unknown;
    try {
      const line = await nextLine(lines);
      if (line === null) return { ok: false, reason: "invalid" };
      first = JSON.parse(line);
    } catch {
      return { ok: false, reason: "invalid" };
    }

    if (isObject(first) && first.format === SESSION_FILE_FORMAT) {
      const data = parseSessionFile(first);
      if (!data) return { ok: false, reason: "invalid" };
      const outcome = await tryAdd(data);
      return {
        ok: true,
        imported: outcome === "imported" ? 1 : 0,
        skipped: outcome === "skipped" ? 1 : 0,
        invalid: 0,
        stopped: outcome === "writeFailed" ? "writeFailed" : null,
        settings: null,
      };
    }

    const header = parseHeader(first);
    if (!header) return { ok: false, reason: "invalid" };

    const counts = { imported: 0, skipped: 0, invalid: 0 };
    let stopped: "corrupt" | "writeFailed" | null = null;
    for (;;) {
      let line: string | null;
      try {
        line = await nextLine(lines);
      } catch {
        stopped = "corrupt";
        break;
      }
      if (line === null) break;

      let data: ParsedSessionFile | null = null;
      try {
        data = parseSessionFile(JSON.parse(line));
      } catch {
      }
      if (!data) {
        counts.invalid++;
      } else {
        const outcome = await tryAdd(data);
        if (outcome === "writeFailed") {
          stopped = "writeFailed";
          break;
        }
        counts[outcome]++;
      }
      onProgress?.(counts.imported + counts.skipped + counts.invalid, header.sessionCount);
    }
    return { ok: true, ...counts, stopped, settings: header.settings };
  } finally {
    await lines.return(undefined);
  }
}

async function tryAdd(data: ParsedSessionFile): Promise<"imported" | "skipped" | "writeFailed"> {
  try {
    return (await addParsedSession(data)) ? "imported" : "skipped";
  } catch {
    return "writeFailed";
  }
}

async function nextLine(lines: AsyncGenerator<string>): Promise<string | null> {
  for (;;) {
    const { done, value } = await lines.next();
    if (done) return null;
    if (value.trim() !== "") return value;
  }
}

// 1行が数十 MB になるため、届いた断片の中だけで改行を探し、行がそろったときに連結する
async function* readLines(stream: ReadableStream<string>): AsyncGenerator<string> {
  const reader = stream.getReader();
  try {
    let parts: string[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      let start = 0;
      let newline = value.indexOf("\n");
      while (newline !== -1) {
        parts.push(value.slice(start, newline));
        yield parts.join("");
        parts = [];
        start = newline + 1;
        newline = value.indexOf("\n", start);
      }
      if (start < value.length) parts.push(value.slice(start));
    }
    if (parts.length > 0) yield parts.join("");
  } finally {
    await reader.cancel().catch(() => {});
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseHeader(value: unknown): { sessionCount: number; settings: BackupSettings } | null {
  if (!isObject(value) || value.format !== BACKUP_FORMAT) return null;
  if (typeof value.version !== "number" || !SUPPORTED_BACKUP_VERSIONS.includes(value.version)) return null;
  // sessionCount は進捗表示にしか使わないため、壊れていても取り込みは続ける
  const sessionCount =
    typeof value.sessionCount === "number" && Number.isInteger(value.sessionCount) && value.sessionCount >= 0
      ? value.sessionCount
      : 0;
  return { sessionCount, settings: parseBackupSettings(value.settings) };
}
