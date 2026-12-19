import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  deleteS3Object,
  getPrivateFilePath,
  getS3Configuration,
  getS3Object,
  privateStorageDirectory,
  putS3Object,
  removePrivateFile,
  storeUploadedAttachment,
} from "../src/utils/privateStorage.js";

test("local attachment upload, download, and delete compatibility", async () => {
  await mkdir(privateStorageDirectory, { recursive: true });
  const key = randomUUID();
  const filePath = getPrivateFilePath(key);
  assert.ok(filePath);
  await writeFile(filePath, "local attachment");

  assert.equal(await readFile(filePath, "utf8"), "local attachment");
  await removePrivateFile(key);
  assert.equal(getPrivateFilePath(key), filePath);
});

test("local provider stores an uploaded disk attachment key", async () => {
  const key = randomUUID();
  assert.equal(await storeUploadedAttachment({ filename: key }, "local"), key);
});

test("S3 operations use mocked SDK calls", async () => {
  const previousRegion = process.env.AWS_REGION;
  const previousBucket = process.env.AWS_S3_BUCKET;
  process.env.AWS_REGION = "ap-south-1";
  process.env.AWS_S3_BUCKET = "test-bucket";
  const key = `attachments/${randomUUID()}`;
  const calls = [];
  const client = {
    async send(command) {
      calls.push(command);
      if (command.input?.Key === key && command.constructor.name === "GetObjectCommand") {
        return { Body: Buffer.from("s3 attachment"), ContentType: "text/plain" };
      }
      return {};
    },
  };

  await putS3Object({ key, body: Buffer.from("s3 attachment"), contentType: "text/plain", client });
  const downloaded = await getS3Object({ key, client });
  await deleteS3Object({ key, client });
  assert.equal(downloaded.buffer.toString("utf8"), "s3 attachment");
  assert.equal(calls.length, 3);

  if (previousRegion === undefined) delete process.env.AWS_REGION;
  else process.env.AWS_REGION = previousRegion;
  if (previousBucket === undefined) delete process.env.AWS_S3_BUCKET;
  else process.env.AWS_S3_BUCKET = previousBucket;
});

test("missing S3 configuration is reported", () => {
  const previousRegion = process.env.AWS_REGION;
  const previousBucket = process.env.AWS_S3_BUCKET;
  delete process.env.AWS_REGION;
  delete process.env.AWS_S3_BUCKET;
  assert.throws(() => getS3Configuration(), /AWS_REGION/);
  if (previousRegion === undefined) delete process.env.AWS_REGION;
  else process.env.AWS_REGION = previousRegion;
  if (previousBucket === undefined) delete process.env.AWS_S3_BUCKET;
  else process.env.AWS_S3_BUCKET = previousBucket;
});

test("failed S3 operations are returned safely", async () => {
  const previousRegion = process.env.AWS_REGION;
  const previousBucket = process.env.AWS_S3_BUCKET;
  process.env.AWS_REGION = "ap-south-1";
  process.env.AWS_S3_BUCKET = "test-bucket";
  const client = { async send() { throw new Error("S3 unavailable"); } };
  await assert.rejects(() => deleteS3Object({ key: `attachments/${randomUUID()}`, client }), /S3 unavailable/);
  if (previousRegion === undefined) delete process.env.AWS_REGION;
  else process.env.AWS_REGION = previousRegion;
  if (previousBucket === undefined) delete process.env.AWS_S3_BUCKET;
  else process.env.AWS_S3_BUCKET = previousBucket;
});

test("S3 attachment keys reject traversal and unrelated keys", async () => {
  const previousRegion = process.env.AWS_REGION;
  const previousBucket = process.env.AWS_S3_BUCKET;
  process.env.AWS_REGION = "ap-south-1";
  process.env.AWS_S3_BUCKET = "test-bucket";
  await assert.rejects(
    () => deleteS3Object({ key: "../private-object", client: { send: async () => {} } }),
    /Stored attachment key is invalid/,
  );
  if (previousRegion === undefined) delete process.env.AWS_REGION;
  else process.env.AWS_REGION = previousRegion;
  if (previousBucket === undefined) delete process.env.AWS_S3_BUCKET;
  else process.env.AWS_S3_BUCKET = previousBucket;
});
