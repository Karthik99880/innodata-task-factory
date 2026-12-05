import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/v4";

test("wraps a single value", () => {
  expect(z.oneOrMany(z.string()).parse("a")).toEqual(["a"]);
});

test("parses an array of values", () => {
  expect(z.oneOrMany(z.string()).parse(["a", "b"])).toEqual(["a", "b"]);
});

test("accepts an empty array", () => {
  expect(z.oneOrMany(z.string()).parse([])).toEqual([]);
});

test("uses the entire array as a single value when it matches", () => {
  expect(z.oneOrMany(z.array(z.string())).parse(["a", "b"])).toEqual([["a", "b"]]);
});

test("checks an empty array as a single value first", () => {
  expect(z.oneOrMany(z.array(z.string())).parse([])).toEqual([[]]);
});

test("falls back to parsing array elements", () => {
  expect(z.oneOrMany(z.array(z.string())).parse([["a"], ["b"]])).toEqual([["a"], ["b"]]);
});

test("reports the single element issue without a union issue", () => {
  const result = z.oneOrMany(z.string()).safeParse(42);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([{ code: "invalid_type", expected: "string", path: [], message: "Invalid input: expected string, received number" }]);
});

test("reports an invalid array element at its index", () => {
  const result = z.oneOrMany(z.string()).safeParse(["a", 42]);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([{ code: "invalid_type", expected: "string", path: [1], message: "Invalid input: expected string, received number" }]);
});

test("reports array issues in element order", () => {
  const result = z.oneOrMany(z.string()).safeParse([1, "ok", false]);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([
    { code: "invalid_type", expected: "string", path: [0], message: "Invalid input: expected string, received number" },
    { code: "invalid_type", expected: "string", path: [2], message: "Invalid input: expected string, received boolean" },
  ]);
});

test("composes paths inside an object", () => {
  const result = z.object({ items: z.oneOrMany(z.string()) }).safeParse({ items: ["a", 42] });
  expect(result.success).toBe(false);
  expect(result.error!.issues[0].path).toEqual(["items", 1]);
});

test("preserves paths inside an element", () => {
  const result = z.oneOrMany(z.object({ name: z.string() })).safeParse([{ name: "a" }, { name: 42 }]);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string", path: [1, "name"] });
});

test("preserves element custom messages", () => {
  const result = z.oneOrMany(z.string({ error: "element error" }), { error: "wrapper error" }).safeParse(42);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string", path: [], message: "element error" });
});

test("accepts string params", () => {
  expect(z.oneOrMany(z.string(), "wrapper error").parse("a")).toEqual(["a"]);
});

test("applies transforms to single and multiple values", () => {
  const schema = z.oneOrMany(z.string().transform((value) => value.length));
  expect(schema.parse("abc")).toEqual([3]);
  expect(schema.parse(["a", "bc"])).toEqual([1, 2]);
});

test("infers input and output independently", () => {
  const schema = z.oneOrMany(z.string().transform((value) => value.length));
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<string | string[]>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<number[]>();
});

test("parses async elements and preserves their order", async () => {
  const schema = z.oneOrMany(z.string().transform(async (value) => value.length));
  expect(await schema.parseAsync("abc")).toEqual([3]);
  expect(await schema.parseAsync(["a", "bc"])).toEqual([1, 2]);
});

test("selects an async array element schema before its elements", async () => {
  const schema = z.oneOrMany(z.array(z.string()).transform(async (value) => value.length));
  expect(await schema.parseAsync(["a", "b"])).toEqual([2]);
});

test("preserves paths for async failures", async () => {
  const schema = z.oneOrMany(z.string().refine(async (value) => value !== "bad", { error: "bad value" }));
  const result = await schema.safeParseAsync(["ok", "bad"]);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toEqual([{ code: "custom", path: [1], message: "bad value" }]);
});