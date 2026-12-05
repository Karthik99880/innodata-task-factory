import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

const schema = () => z.object({ a: z.optional(z.string()), b: z.optional(z.string()) }).check(z.requireOneOf(["a", "b"]));

test("accepts either or both defined keys", () => {
  const s = schema();
  expect(s.parse({ a: "x" })).toEqual({ a: "x" });
  expect(s.parse({ b: "y" })).toEqual({ b: "y" });
  expect(s.parse({ a: "x", b: "y" })).toEqual({ a: "x", b: "y" });
});

test("reports one custom object issue for absent or undefined values", () => {
  for (const value of [{}, { a: undefined, b: undefined }]) {
    const issues = schema().safeParse(value).error!.issues;
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "custom", path: [] });
    expect(Object.keys(issues[0]).sort()).toEqual(["code", "message", "path"]);
  }
});

test("treats null and other falsy values as present", () => {
  const s = z.object({ a: z.optional(z.nullable(z.union([z.literal(false), z.literal(0), z.literal("")]))) }).check(z.requireOneOf(["a"]));
  for (const value of [null, false, 0, ""] as const) expect(s.parse({ a: value })).toEqual({ a: value });
});

test("rejects an empty list immediately", () => {
  expect(() => z.requireOneOf([])).toThrow();
});

test("places nested issues at the object path", () => {
  const s = z.object({ inner: schema() });
  const issues = s.safeParse({ inner: {} }).error!.issues;
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ code: "custom", path: ["inner"] });
});

test("runs after continuable field failures but respects aborting failures", () => {
  const s = z.object({ a: z.optional(z.string()), name: z.string().check(z.minLength(2)) }).check(z.requireOneOf(["a"]));
  const issues = s.safeParse({ name: "x" }).error!.issues;
  expect(issues).toHaveLength(2);
  expect(issues[0]).toMatchObject({ code: "too_small", path: ["name"] });
  expect(issues[1]).toMatchObject({ code: "custom", path: [] });
  const aborted = s.safeParse({ name: 1 }).error!.issues;
  expect(aborted).toHaveLength(1);
  expect(aborted[0]).toMatchObject({ code: "invalid_type", path: ["name"] });
});

test("supports custom messages", () => {
  for (const params of ["choose one", { error: "choose one" }, { message: "choose one" }]) {
    const s = z.object({ a: z.optional(z.string()) }).check(z.requireOneOf(["a"], params));
    expect(s.safeParse({}).error!.issues).toEqual([{ code: "custom", path: [], message: "choose one" }]);
  }
});

test("checks parsed defaults and retains input and output types", () => {
  const original = z.object({ a: z._default(z.string(), "fallback") });
  const checked = original.check(z.requireOneOf(["a"] as const));
  expectTypeOf<z.input<typeof checked>>().toEqualTypeOf<z.input<typeof original>>();
  expectTypeOf<z.output<typeof checked>>().toEqualTypeOf<z.output<typeof original>>();
  expect(checked.parse({ extra: true })).toEqual({ a: "fallback" });
});