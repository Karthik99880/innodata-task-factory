import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

test("accepts and rejects decimals", () => {
  const schema = z.number().check(z.maxDecimals(2));
  expect(z.parse(schema, 1.23)).toBe(1.23);
  expect(z.safeParse(schema, 1.234).success).toBe(false);
});

test("reports a custom issue and nested path", () => {
  const schema = z.object({ value: z.number().check(z.maxDecimals(2)) });
  const result = z.safeParse(schema, { value: 1.234 });
  expect(result.error!.issues).toHaveLength(1);
  expect(result.error!.issues[0]).toMatchObject({ code: "custom", path: ["value"], params: { maxDecimals: 2 } });
});

test("handles zero places and signs", () => {
  const schema = z.number().check(z.maxDecimals(0));
  expect(z.parse(schema, -12)).toBe(-12);
  expect(z.safeParse(schema, -1.2).success).toBe(false);
});

test("counts scientific notation", () => {
  expect(z.parse(z.number().check(z.maxDecimals(9)), 1.23e-7)).toBe(1.23e-7);
  expect(z.safeParse(z.number().check(z.maxDecimals(8)), 1.23e-7).success).toBe(false);
});

test("does not round floating point results", () => {
  const schema = z.number().check(z.maxDecimals(2));
  expect(z.parse(schema, 0.3)).toBe(0.3);
  expect(z.safeParse(schema, 0.1 + 0.2).success).toBe(false);
});

test("rejects invalid limits at definition", () => {
  for (const n of [-1, 0.5, NaN, Infinity, -Infinity]) expect(() => z.maxDecimals(n)).toThrow();
});

test("honors a custom message", () => {
  const result = z.safeParse(z.number().check(z.maxDecimals(2, { error: "too precise" })), 1.234);
  expect(result.error!.issues[0]).toMatchObject({ code: "custom", params: { maxDecimals: 2 }, message: "too precise" });
});

test("preserves number type errors", () => {
  const schema = z.number().check(z.maxDecimals(2));
  for (const value of ["1.23", NaN, Infinity]) {
    const result = z.safeParse(schema, value);
    expect(result.error!.issues).toHaveLength(1);
    expect(result.error!.issues[0].code).toBe("invalid_type");
  }
});

test("composes checks and preserves types", () => {
  const schema = z.number().check(z.maxDecimals(2), z.minimum(10));
  const result = z.safeParse(schema, 1.234);
  expect(result.error!.issues.map((issue) => issue.code)).toEqual(["custom", "too_small"]);
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<number>();
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<number>();
});