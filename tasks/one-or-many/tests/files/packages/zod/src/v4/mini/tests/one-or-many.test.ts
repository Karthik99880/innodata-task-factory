import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

test("parses a single value", () => {
  expect(z.oneOrMany(z.string()).parse("a")).toEqual(["a"]);
});

test("parses arrays including an empty array", () => {
  const schema = z.oneOrMany(z.string());
  expect(schema.parse(["a", "b"])).toEqual(["a", "b"]);
  expect(schema.parse([])).toEqual([]);
});

test("tries an array schema as one value first", () => {
  const schema = z.oneOrMany(z.array(z.string()));
  expect(schema.parse(["a", "b"])).toEqual([["a", "b"]]);
  expect(schema.parse([])).toEqual([[]]);
  expect(schema.parse([["a"], ["b"]])).toEqual([["a"], ["b"]]);
});

test("forwards a single element issue", () => {
  const result = z.oneOrMany(z.string(), "wrapper error").safeParse(42);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string", path: [] });
});

test("preserves nested array element paths", () => {
  const schema = z.object({ items: z.oneOrMany(z.object({ name: z.string() })) });
  const result = schema.safeParse({ items: [{ name: "a" }, { name: 42 }] });
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string", path: ["items", 1, "name"] });
});

test("infers transformed input and output types", () => {
  const schema = z.oneOrMany(z.pipe(z.string(), z.transform((value) => value.length)), { error: "wrapper error" });
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<string | string[]>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<number[]>();
  expect(schema.parse(["a", "bc"])).toEqual([1, 2]);
});

test("parses async element schemas", async () => {
  const schema = z.oneOrMany(z.pipe(z.string(), z.transform(async (value) => value.length)));
  expect(await schema.parseAsync("abc")).toEqual([3]);
  expect(await schema.parseAsync(["a", "bc"])).toEqual([1, 2]);
});

test("reports async failures at the element index", async () => {
  const schema = z.oneOrMany(z.pipe(z.string(), z.transform(async (value) => value.length)));
  const result = await schema.safeParseAsync(["a", 42]);
  expect(result.success).toBe(false);
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "invalid_type", expected: "string", path: [1] });
});