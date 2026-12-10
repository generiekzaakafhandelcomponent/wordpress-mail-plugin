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
import { MailError, toErrorResult } from "../src/errors.js";
import {
  fromSendMailProperties,
  fromSendRenderedPayload,
  fromSendTemplatePayload,
  parsePlaceholders,
  textToHtml,
} from "../src/payload.js";

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof MailError) return e.errorCode;
    throw e;
  }
  throw new Error("expected a MailError");
}

const base = { to: [{ email: "jane@x.nl", name: "Jane" }], templateId: "Welkom" };

describe("fromSendTemplatePayload", () => {
  it("maps a full supported payload", () => {
    expect(
      fromSendTemplatePayload({ ...base, subject: "Hallo", placeholders: { a: 1 }, reference: "ref-1", cc: [], bcc: [], replyTo: [], attachments: [] })
    ).toEqual({
      to: { email: "jane@x.nl", name: "Jane" },
      templateId: "Welkom",
      subject: "Hallo",
      placeholders: { a: 1 },
      reference: "ref-1",
    });
  });

  it("defaults placeholders to an empty object", () => {
    expect(fromSendTemplatePayload(base).placeholders).toEqual({});
  });

  it.each([
    ["cc", { cc: [{ email: "b@x.nl" }] }],
    ["bcc", { bcc: [{ email: "b@x.nl" }] }],
    ["replyTo", { replyTo: [{ email: "b@x.nl" }] }],
    ["from", { from: { email: "b@x.nl" } }],
    ["attachments", { attachments: [{ filename: "a.pdf", contentBase64: "AA==" }] }],
    ["second to", { to: [{ email: "a@x.nl" }, { email: "b@x.nl" }] }],
    ["unknown field", { html: "<p/>" }],
    ["unknown recipient field", { to: [{ email: "a@x.nl", phone: "+31612345678" }] }],
  ])("rejects %s with UNSUPPORTED_FIELD", (_, extra) => {
    expect(codeOf(() => fromSendTemplatePayload({ ...base, ...extra }))).toBe("UNSUPPORTED_FIELD");
  });

  it("leaves out a display name WordPress cannot carry instead of failing", () => {
    expect(fromSendTemplatePayload({ ...base, to: [{ email: "a@x.nl", name: 'Jansen, J. "Jöns"' }] }).to).toEqual({
      email: "a@x.nl",
    });
  });

  it("names the unsupported field", () => {
    expect(() => fromSendTemplatePayload({ ...base, from: { email: "b@x.nl" } })).toThrowError(
      "WordPress mail does not support from"
    );
  });

  it.each([
    ["non-object", "x"],
    ["missing to", { templateId: "Welkom" }],
    ["empty to", { ...base, to: [] }],
    ["bad email", { ...base, to: [{ email: "nope" }] }],
    ["missing templateId", { to: base.to }],
    ["blank templateId", { ...base, templateId: "  " }],
    ["array placeholders", { ...base, placeholders: [] }],
    ["numeric subject", { ...base, subject: 1 }],
  ])("rejects %s with INVALID_PAYLOAD", (_, payload) => {
    expect(codeOf(() => fromSendTemplatePayload(payload))).toBe("INVALID_PAYLOAD");
  });
});

describe("textToHtml", () => {
  it("escapes HTML and turns every newline style into <br>", () => {
    expect(textToHtml(`a < b & "c" > 'd'`)).toBe("a &lt; b &amp; &quot;c&quot; &gt; &#39;d&#39;");
    expect(textToHtml("one\ntwo\r\nthree\rfour\n\nfive")).toBe("one<br>two<br>three<br>four<br><br>five");
    expect(textToHtml("<br>")).toBe("&lt;br&gt;");
    expect(textToHtml("")).toBe("");
  });
});

describe("fromSendRenderedPayload", () => {
  const rendered = { to: [{ email: "jane@x.nl", name: "Jane" }], subject: " Hallo " };

  it("sends html as-is through the pass-through template", () => {
    expect(
      fromSendRenderedPayload({ ...rendered, html: "<p>Hi & bye</p>", reference: "ref-1", cc: [], attachments: [] }, "Doorgeefsjabloon")
    ).toEqual({
      to: { email: "jane@x.nl", name: "Jane" },
      templateId: "Doorgeefsjabloon",
      subject: "Hallo",
      placeholders: {},
      body: "<p>Hi & bye</p>",
      reference: "ref-1",
    });
  });

  it("escapes text-only bodies", () => {
    expect(fromSendRenderedPayload({ ...rendered, text: "a < b\nc" }, "T").body).toBe("a &lt; b<br>c");
  });

  it("keeps an empty html body", () => {
    expect(fromSendRenderedPayload({ ...rendered, html: "" }, "T").body).toBe("");
  });

  it("rejects text next to html", () => {
    expect(() => fromSendRenderedPayload({ ...rendered, html: "<p/>", text: "x" }, "T")).toThrowError(
      "WordPress mail does not support text next to html"
    );
  });

  it.each([
    ["cc", { cc: [{ email: "b@x.nl" }] }],
    ["bcc", { bcc: [{ email: "b@x.nl" }] }],
    ["replyTo", { replyTo: [{ email: "b@x.nl" }] }],
    ["from", { from: { email: "b@x.nl", name: "Gemeente" } }],
    ["attachments", { attachments: [{ filename: "a.pdf", contentBase64: "AA==" }] }],
    ["second to", { to: [{ email: "a@x.nl" }, { email: "b@x.nl" }] }],
    ["templateId", { templateId: "Welkom" }],
    ["placeholders", { placeholders: {} }],
  ])("rejects %s with UNSUPPORTED_FIELD", (_, extra) => {
    expect(codeOf(() => fromSendRenderedPayload({ ...rendered, html: "<p/>", ...extra }, "T"))).toBe("UNSUPPORTED_FIELD");
  });

  it.each([
    ["non-object", "x"],
    ["neither html nor text", { ...rendered }],
    ["missing subject", { to: rendered.to, html: "<p/>" }],
    ["blank subject", { ...rendered, subject: " ", html: "<p/>" }],
    ["numeric html", { ...rendered, html: 1 }],
    ["missing to", { subject: "Hallo", html: "<p/>" }],
    ["bad email", { ...rendered, to: [{ email: "nope" }], html: "<p/>" }],
  ])("rejects %s with INVALID_PAYLOAD", (_, payload) => {
    expect(codeOf(() => fromSendRenderedPayload(payload, "T"))).toBe("INVALID_PAYLOAD");
  });
});

describe("parsePlaceholders", () => {
  it("accepts a JSON string, an object or nothing", () => {
    expect(parsePlaceholders('{"a": {"b": 1}}')).toEqual({ a: { b: 1 } });
    expect(parsePlaceholders({ a: 1 })).toEqual({ a: 1 });
    expect(parsePlaceholders(undefined)).toEqual({});
    expect(parsePlaceholders("  ")).toEqual({});
  });

  it("rejects bad JSON and non-objects", () => {
    expect(() => parsePlaceholders("{a:")).toThrowError("INVALID_PAYLOAD: placeholders is not valid JSON");
    expect(codeOf(() => parsePlaceholders("[1]"))).toBe("INVALID_PAYLOAD");
    expect(codeOf(() => parsePlaceholders("null"))).toBe("INVALID_PAYLOAD");
    expect(codeOf(() => parsePlaceholders(42))).toBe("INVALID_PAYLOAD");
  });
});

describe("fromSendMailProperties", () => {
  it("maps the action properties and adds the business key", () => {
    expect(
      fromSendMailProperties(
        { to: "Jane <jane@x.nl>", templateId: "Welkom", subject: " Hallo ", placeholders: '{"firstName":"Jane"}' },
        "doc-1"
      )
    ).toEqual({
      to: { email: "jane@x.nl", name: "Jane" },
      templateId: "Welkom",
      subject: "Hallo",
      placeholders: { firstName: "Jane" },
      businessKey: "doc-1",
    });
  });

  it("omits an empty business key and subject", () => {
    const request = fromSendMailProperties({ to: "jane@x.nl", templateId: "Welkom", subject: "" }, "");
    expect(request).toEqual({ to: { email: "jane@x.nl" }, templateId: "Welkom", placeholders: {} });
  });

  it("rejects more than one recipient", () => {
    expect(codeOf(() => fromSendMailProperties({ to: "a@x.nl, b@x.nl", templateId: "T" }))).toBe("UNSUPPORTED_FIELD");
  });

  it.each([
    ["missing to", { templateId: "T" }],
    ["only separators", { to: " , ", templateId: "T" }],
    ["non-string to", { to: 5, templateId: "T" }],
    ["missing template", { to: "a@x.nl" }],
    ["bad placeholders", { to: "a@x.nl", templateId: "T", placeholders: "nope" }],
  ])("rejects %s with INVALID_PAYLOAD", (_, properties) => {
    expect(codeOf(() => fromSendMailProperties(properties))).toBe("INVALID_PAYLOAD");
  });
});

describe("toErrorResult", () => {
  it("keeps mail error codes and wraps anything else", () => {
    expect(toErrorResult(new MailError("PROVIDER_REJECTED", "no"))).toEqual({
      status: "error",
      errorCode: "PROVIDER_REJECTED",
      errorMessage: "no",
    });
    expect(toErrorResult(new Error("boom")).errorCode).toBe("PROVIDER_UNAVAILABLE");
  });
});
