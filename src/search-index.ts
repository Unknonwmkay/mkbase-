import { rm } from "node:fs/promises";
import { join } from "node:path";
import {
  SEARCH_INDEX_LEGACY_PATH,
  SEARCH_INDEX_MANIFEST_PATH,
  SEARCH_INDEX_SHARD_DIR,
  SEARCH_INDEX_SHARD_MAX_BYTES,
} from "./config.ts";
import { pathExists, readJson, writeJson, writeText } from "./fs-utils.ts";
import type { AuditRecord, SearchIndex, SearchIndexManifest, SearchIndexShard, SearchIndexShardSummary } from "./types.ts";

export interface PlannedSearchIndexShard extends SearchIndexShardSummary {
  readonly text: string;
}

export async function writeSearchIndex(index: SearchIndex): Promise<SearchIndexManifest> {
  const plannedShards = planSearchIndexShards(index, SEARCH_INDEX_SHARD_MAX_BYTES);

  await rm(SEARCH_INDEX_SHARD_DIR, { recursive: true, force: true });
  await rm(SEARCH_INDEX_LEGACY_PATH, { force: true });

  for (const shard of plannedShards) {
    await writeText(shard.path, shard.text);
  }

  const manifest: SearchIndexManifest = {
    generatedAt: index.generatedAt,
    sourceRoot: index.sourceRoot,
    recordCount: index.recordCount,
    shardSizeLimitBytes: SEARCH_INDEX_SHARD_MAX_BYTES,
    shards: plannedShards.map(({ text: _text, ...summary }) => summary),
  };
  await writeJson(SEARCH_INDEX_MANIFEST_PATH, manifest);
  return manifest;
}

export async function readSearchIndex(): Promise<SearchIndex> {
  if (await pathExists(SEARCH_INDEX_MANIFEST_PATH)) {
    const manifest = await readJson<SearchIndexManifest>(SEARCH_INDEX_MANIFEST_PATH);
    const records: AuditRecord[] = [];

    for (const shardSummary of manifest.shards) {
      const shard = await readJson<SearchIndexShard>(shardSummary.path);
      records.push(...shard.records);
    }

    return {
      generatedAt: manifest.generatedAt,
      sourceRoot: manifest.sourceRoot,
      recordCount: records.length,
      records,
    };
  }

  if (await pathExists(SEARCH_INDEX_LEGACY_PATH)) {
    return readJson<SearchIndex>(SEARCH_INDEX_LEGACY_PATH);
  }

  throw new Error("검색 인덱스가 없습니다. 먼저 npm run ingest를 실행하세요.");
}

export function planSearchIndexShards(index: SearchIndex, maxBytes: number): readonly PlannedSearchIndexShard[] {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new Error("검색 인덱스 shard 크기는 양수여야 합니다.");
  }

  const shards: PlannedSearchIndexShard[] = [];
  let sequence = 1;
  let recordTexts: string[] = [];
  let records: AuditRecord[] = [];
  let recordsByteSize = 0;

  for (const record of index.records) {
    const recordText = JSON.stringify(record);
    const recordByteSize = Buffer.byteLength(recordText);
    const nextRecordsByteSize = appendRecordByteSize(recordsByteSize, recordByteSize, recordTexts.length);
    const nextShardByteSize = shardByteSize(index, shardId(sequence), recordTexts.length + 1, nextRecordsByteSize);

    if (recordTexts.length > 0 && nextShardByteSize > maxBytes) {
      shards.push(buildPlannedShard(index, sequence, records, recordTexts));
      sequence += 1;
      recordTexts = [];
      records = [];
      recordsByteSize = 0;
    }

    recordsByteSize = appendRecordByteSize(recordsByteSize, recordByteSize, recordTexts.length);
    recordTexts.push(recordText);
    records.push(record);
  }

  if (recordTexts.length > 0) {
    shards.push(buildPlannedShard(index, sequence, records, recordTexts));
  }

  return shards;
}

function buildPlannedShard(
  index: SearchIndex,
  sequence: number,
  records: readonly AuditRecord[],
  recordTexts: readonly string[],
): PlannedSearchIndexShard {
  const id = shardId(sequence);
  const text = buildShardText(index, id, recordTexts);
  return {
    id,
    path: join(SEARCH_INDEX_SHARD_DIR, `${id}.json`),
    recordCount: records.length,
    byteSize: Buffer.byteLength(text),
    firstRecordId: records[0]?.id || "",
    lastRecordId: records[records.length - 1]?.id || "",
    text,
  };
}

function appendRecordByteSize(currentBytes: number, recordBytes: number, currentRecordCount: number): number {
  const commaBytes = currentRecordCount > 0 ? 1 : 0;
  return currentBytes + commaBytes + recordBytes;
}

function shardByteSize(index: SearchIndex, id: string, recordCount: number, recordsByteSize: number): number {
  return Buffer.byteLength(shardPrefix(index, id, recordCount)) + recordsByteSize + Buffer.byteLength(shardSuffix());
}

function buildShardText(index: SearchIndex, id: string, recordTexts: readonly string[]): string {
  return `${shardPrefix(index, id, recordTexts.length)}${recordTexts.join(",")}${shardSuffix()}`;
}

function shardPrefix(index: SearchIndex, id: string, recordCount: number): string {
  return `{"generatedAt":${JSON.stringify(index.generatedAt)},"sourceRoot":${JSON.stringify(index.sourceRoot)},"recordCount":${recordCount},"shardId":${JSON.stringify(id)},"records":[`;
}

function shardSuffix(): string {
  return "]}\n";
}

function shardId(sequence: number): string {
  return `part-${String(sequence).padStart(4, "0")}`;
}
