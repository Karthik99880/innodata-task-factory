import { expect, expectTypeOf, test } from "vitest";
import * as z from "zod/mini";

test("clamps numbers to inclusive bounds", () => {
  const schema = z.number().check(z.clamp(0, 10));
  expect([-3, 0, 5, 10, 15].map((value) => schema.parse(value))).toEqual([0, 0, 5, 10, 10]);
});

test("preserves negative zero and supports equal bounds", () => {
  expect(Object.is(z.number().check(z.clamp(0, 10)).parse(-0), -0)).toBe(true);
  expect(z.number().check(z.clamp(4, 4)).parse(9)).toBe(4);
});

test("clamps bigints", () => {
  const schema = z.bigint().check(z.clamp(0n, 10n));
  expect([-1n, 5n, 11n].map((value) => schema.parse(value))).toEqual([0n, 5n, 10n]);
});

test("rejects reversed bounds at check construction", () => {
  expect(() => z.clamp(10, 0)).toThrow("Minimum must be less than or equal to maximum");
  expect(() => z.clamp(10n, 0n)).toThrow("Minimum must be less than or equal to maximum");
});

test("checks execute in order", () => {
  expect(z.number().check(z.clamp(0, 10), z.lte(10)).parse(15)).toBe(10);
  const result = z.number().check(z.lte(10), z.clamp(0, 10)).safeParse(15);
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues[0]).toMatchObject({ code: "too_big", origin: "number", maximum: 10, inclusive: true, path: [] });
});

test("base validation rejects NaN and wrong types", () => {
  const number = z.number().check(z.clamp(0, 10));
  const nan = number.safeParse(NaN);
  expect(nan.success).toBe(false);
  if (!nan.success) expect(nan.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "number", received: "NaN", path: [] });
  const bigint = z.bigint().check(z.clamp(0n, 10n)).safeParse(5);
  expect(bigint.success).toBe(false);
  if (!bigint.success) expect(bigint.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "bigint" });
});

test("checks and schemas retain primitive types", () => {
  const numberCheck = z.clamp(0, 10);
  const bigintCheck = z.clamp(0n, 10n);
  const number = z.number().check(numberCheck);
  const bigint = z.bigint().check(bigintCheck);
  expectTypeOf(numberCheck).toEqualTypeOf<z.core.$ZodCheckOverwrite<number>>();
  expectTypeOf(bigintCheck).toEqualTypeOf<z.core.$ZodCheckOverwrite<bigint>>();
  expectTypeOf<z.input<typeof number>>().toEqualTypeOf<number>();
  expectTypeOf<z.output<typeof number>>().toEqualTypeOf<number>();
  expectTypeOf<z.input<typeof bigint>>().toEqualTypeOf<bigint>();
  expectTypeOf<z.output<typeof bigint>>().toEqualTypeOf<bigint>();
  expect(number.parse(15)).toBe(10);
});

test("composes in objects and asynchronous parsing", async () => {
  const schema = z.object({ value: z.number().check(z.clamp(0, 10)) });
  await expect(schema.parseAsync({ value: 15 })).resolves.toEqual({ value: 10 });
  const result = schema.safeParse({ value: NaN });
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues[0]).toMatchObject({ code: "invalid_type", expected: "number", received: "NaN", path: ["value"] });
});