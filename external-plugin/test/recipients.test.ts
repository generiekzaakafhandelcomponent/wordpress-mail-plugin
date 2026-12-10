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
import { formatTo, parseAddress, parseAddressList, splitAddressList, validateRecipient } from "../src/recipients.js";

describe("splitAddressList", () => {
  it("splits on commas and semicolons", () => {
    expect(splitAddressList("a@x.nl, b@y.nl; c@z.nl")).toEqual(["a@x.nl", "b@y.nl", "c@z.nl"]);
  });

  it("keeps separators inside quotes and angle brackets", () => {
    expect(splitAddressList('"Doe, Jane" <jane@x.nl>, b@y.nl')).toEqual(['"Doe, Jane" <jane@x.nl>', "b@y.nl"]);
  });

  it("drops empty entries", () => {
    expect(splitAddressList(" a@x.nl, ,;")).toEqual(["a@x.nl"]);
    expect(splitAddressList("  ")).toEqual([]);
  });
});

describe("parseAddress", () => {
  it("parses a bare address", () => {
    expect(parseAddress(" jane@x.nl ")).toEqual({ email: "jane@x.nl" });
  });

  it("parses name and address", () => {
    expect(parseAddress("Jane Doe <jane@x.nl>")).toEqual({ email: "jane@x.nl", name: "Jane Doe" });
  });

  it("unquotes a quoted name", () => {
    expect(parseAddress('"Jane \\"JD\\" Doe" <jane@x.nl>')).toEqual({ email: "jane@x.nl", name: 'Jane "JD" Doe' });
  });

  it("treats empty brackets name as absent", () => {
    expect(parseAddress("<jane@x.nl>")).toEqual({ email: "jane@x.nl" });
  });

  it("parses a list", () => {
    expect(parseAddressList("A <a@x.nl>, b@y.nl")).toEqual([{ email: "a@x.nl", name: "A" }, { email: "b@y.nl" }]);
  });
});

describe("validateRecipient", () => {
  it("accepts and trims a valid recipient", () => {
    expect(validateRecipient({ email: " a@x.nl ", name: " A " }, "to")).toEqual({ email: "a@x.nl", name: "A" });
  });

  it.each(["", "no-at-sign", "a@", "@x.nl", "a b@x.nl", "a@x.nl\r\nBcc: e@vil.nl"])("rejects %j", (email) => {
    expect(() => validateRecipient({ email }, "to")).toThrowError(/INVALID_PAYLOAD/);
  });

  it.each(["Doe, Jane", "A <b>", 'Say "hi"', "line\nbreak", "a;b"])("rejects name %j", (name) => {
    expect(() => validateRecipient({ email: "a@x.nl", name }, "to")).toThrowError(/INVALID_PAYLOAD/);
  });
});

describe("formatTo", () => {
  it("formats like the classic plugin", () => {
    expect(formatTo({ email: "a@x.nl", name: "Jane" })).toBe("Jane <a@x.nl>");
    expect(formatTo({ email: "a@x.nl" })).toBe("<a@x.nl>");
  });
});
