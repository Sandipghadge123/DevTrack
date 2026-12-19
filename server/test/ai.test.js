import test from "node:test";
import assert from "node:assert/strict";
import {
  generateWithMock,
  getAiProviderName,
  generateWithBedrock,
} from "../src/ai/providers.js";

test("mock AI provider returns clearly labeled demo responses", async () => {
  const previousProvider = process.env.AI_PROVIDER;
  const previousEnvironment = process.env.NODE_ENV;
  process.env.AI_PROVIDER = "mock";
  delete process.env.NODE_ENV;
  const result = await generateWithMock("Summarize this project", {
    project: { name: "Launch" },
    tasks: [{ title: "First task", status: "todo" }],
  });
  assert.equal(result.demo, true);
  assert.match(result.text, /\[Demo mode\]/);
  assert.equal(getAiProviderName(), "mock");
  if (previousProvider === undefined) delete process.env.AI_PROVIDER;
  else process.env.AI_PROVIDER = previousProvider;
  if (previousEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousEnvironment;
});

test("mock AI provider is rejected in production", () => {
  const previousProvider = process.env.AI_PROVIDER;
  const previousEnvironment = process.env.NODE_ENV;
  process.env.AI_PROVIDER = "mock";
  process.env.NODE_ENV = "production";
  assert.throws(() => getAiProviderName(), /cannot be used in production/);
  if (previousProvider === undefined) delete process.env.AI_PROVIDER;
  else process.env.AI_PROVIDER = previousProvider;
  if (previousEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousEnvironment;
});

test("Bedrock configuration requires a region", async () => {
  const previousRegion = process.env.AI_AWS_REGION;
  const previousAwsRegion = process.env.AWS_REGION;
  delete process.env.AI_AWS_REGION;
  delete process.env.AWS_REGION;
  await assert.rejects(
    () => generateWithBedrock("Hello", { project: null, tasks: [] }),
    /must be configured/,
  );
  if (previousRegion === undefined) delete process.env.AI_AWS_REGION;
  else process.env.AI_AWS_REGION = previousRegion;
  if (previousAwsRegion === undefined) delete process.env.AWS_REGION;
  else process.env.AWS_REGION = previousAwsRegion;
});

test("unsupported AI provider is rejected", () => {
  const previousProvider = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = "other";
  assert.throws(() => getAiProviderName(), /mock.*bedrock/);
  if (previousProvider === undefined) delete process.env.AI_PROVIDER;
  else process.env.AI_PROVIDER = previousProvider;
});
