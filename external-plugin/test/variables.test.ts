/*
 * Copyright 2015-2026 Ritense BV, the Netherlands.
 *
 * Licensed under EUPL, Version 1.2 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * https://joinup.ec.europa.eu/collection/eupl/eupl-text-eupl-12
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" basis,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { describe, expect, it } from "vitest";
import { buildVariables, flattenPlaceholders, toVariableKey } from "../src/variables.js";

describe("toVariableKey", () => {
  it.each([
    ["name", "NAME"],
    ["firstName", "FIRST_NAME"],
    ["myURLValue", "MY_URLVALUE"],
    ["business-key", "BUSINESS_KEY"],
    ["address2", "ADDRESS_"],
    ["straat naam", "STRAAT_NAAM"],
  ])("%s -> %s", (key, expected) => {
    expect(toVariableKey(key)).toBe(expected);
  });
});

describe("flattenPlaceholders", () => {
  it("flattens nested objects with underscores", () => {
    expect(flattenPlaceholders({ applicant: { firstName: "Jane", age: 30, adult: true } })).toEqual({
      APPLICANT_FIRST_NAME: "Jane",
      APPLICANT_AGE: 30,
      APPLICANT_ADULT: true,
    });
  });

  it("skips null values like the classic plugin", () => {
    expect(flattenPlaceholders({ a: null, b: "x" })).toEqual({ B: "x" });
  });

  it("rejects lists instead of dropping them", () => {
    expect(() => flattenPlaceholders({ items: ["a"] })).toThrowError(
      "UNSUPPORTED_FIELD: WordPress mail does not support list values (placeholders.items)"
    );
  });

  it("lets a later key win on collision", () => {
    expect(flattenPlaceholders({ firstName: "a", first_name: "b" })).toEqual({ FIRST_NAME: "b" });
  });
});

describe("buildVariables", () => {
  it("mirrors the classic var / business-key / SUBJECT mapping", () => {
    expect(buildVariables({ firstName: "Jane" }, "Hello", "bk-1")).toEqual({
      BUSINESS_KEY: "bk-1",
      VAR_FIRST_NAME: "Jane",
      SUBJECT: "Hello",
    });
  });

  it("adds a body as BODY, even when empty", () => {
    expect(buildVariables({}, "Hello", undefined, "<p>Hi</p>")).toEqual({ SUBJECT: "Hello", BODY: "<p>Hi</p>" });
    expect(buildVariables({}, "Hello", undefined, "")).toEqual({ SUBJECT: "Hello", BODY: "" });
  });

  it("leaves out an empty subject and business key", () => {
    expect(buildVariables({}, "", "")).toEqual({});
  });
});
