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
import { MailError } from "../src/errors.js";
import {
  buildMultipart,
  buildSendRequest,
  endpoint,
  findTemplateId,
  interpretSendReply,
  mapHttpError,
  parseTemplates,
  readConfiguration,
  requireRenderedTemplateName,
  sendTemplate,
  type HttpCall,
  type HttpReply,
} from "../src/wordpress.js";

const config = { baseUrl: "https://mail.example.nl/" };
const templates = { success: true, message: "ok", emails: [{ id: 12, post_title: "Welkom" }, { id: "13", post_title: "Bevestiging" }] };

function fakeHttp(replies: HttpReply[]) {
  const calls: HttpCall[] = [];
  const http = (call: HttpCall): HttpReply => {
    calls.push(call);
    const reply = replies.shift();
    if (!reply) throw new Error("unexpected call");
    return reply;
  };
  return { http, calls };
}

const ok = (body: unknown): HttpReply => ({ status: 200, headers: {}, body });

function errorOf(fn: () => unknown): MailError {
  try {
    fn();
  } catch (e) {
    if (e instanceof MailError) return e;
    throw e;
  }
  throw new Error("expected a MailError");
}

describe("endpoint", () => {
  it("appends encoded segments and keeps the base path", () => {
    expect(endpoint("https://x.nl/", "wp-json", "email", "v1", "get")).toBe("https://x.nl/wp-json/email/v1/get");
    expect(endpoint("https://x.nl/site//", "send", "a b/c")).toBe("https://x.nl/site/send/a%20b%2Fc");
  });
});

describe("readConfiguration", () => {
  it("requires a base URL", () => {
    expect(readConfiguration({ baseUrl: " https://x.nl " })).toEqual({ baseUrl: "https://x.nl" });
    expect(errorOf(() => readConfiguration({})).errorCode).toBe("INVALID_CONFIGURATION");
  });

  it("reads an optional default template", () => {
    expect(readConfiguration({ baseUrl: "https://x.nl", renderedTemplateName: " Doorgeef " })).toEqual({
      baseUrl: "https://x.nl",
      renderedTemplateName: "Doorgeef",
    });
    expect(readConfiguration({ baseUrl: "https://x.nl", renderedTemplateName: " " })).toEqual({ baseUrl: "https://x.nl" });
  });
});

describe("requireRenderedTemplateName", () => {
  it("returns the configured template", () => {
    expect(requireRenderedTemplateName({ baseUrl: "https://x.nl", renderedTemplateName: "Doorgeef" })).toBe("Doorgeef");
  });

  it.each([
    ["missing", {}],
    ["blank", { renderedTemplateName: "  " }],
    ["not a string", { renderedTemplateName: 5 }],
  ])("answers INVALID_CONFIGURATION when %s", (_, extra) => {
    const error = errorOf(() => requireRenderedTemplateName({ baseUrl: "https://x.nl", ...extra }));
    expect(error.errorCode).toBe("INVALID_CONFIGURATION");
    expect(error.errorMessage).toContain("renderedTemplateName");
  });
});

describe("templates", () => {
  it("parses ids as strings", () => {
    expect(parseTemplates(templates)).toEqual([
      { id: "12", postTitle: "Welkom" },
      { id: "13", postTitle: "Bevestiging" },
    ]);
  });

  it("rejects an unexpected list", () => {
    expect(errorOf(() => parseTemplates("<html>")).errorCode).toBe("PROVIDER_UNAVAILABLE");
  });

  it("finds by title first, then by id", () => {
    const list = [{ id: "1", postTitle: "2" }, { id: "2", postTitle: "Other" }];
    expect(findTemplateId(list, "2")).toBe("1");
    expect(findTemplateId(list, "Other")).toBe("2");
    expect(findTemplateId(list, "1")).toBe("1");
  });

  it("rejects an unknown template", () => {
    const error = errorOf(() => findTemplateId([], "Nope"));
    expect(error.errorCode).toBe("PROVIDER_REJECTED");
    expect(error.errorMessage).toContain("'Nope'");
  });
});

describe("mapHttpError", () => {
  it.each([
    [401, "PROVIDER_AUTH_FAILED"],
    [403, "PROVIDER_AUTH_FAILED"],
    [400, "PROVIDER_REJECTED"],
    [404, "PROVIDER_REJECTED"],
    [422, "PROVIDER_REJECTED"],
    [500, "PROVIDER_UNAVAILABLE"],
    [502, "PROVIDER_UNAVAILABLE"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("%i -> %s", (status, code) => {
    expect(mapHttpError(status, {}, "send").errorCode).toBe(code);
  });

  it("includes a truncated provider message", () => {
    const error = mapHttpError(400, { message: "x".repeat(500) }, "send");
    expect(error.errorMessage).toBe(`WordPress mail send failed with HTTP 400: ${"x".repeat(200)}`);
    expect(mapHttpError(502, { error: "http_request failed: timeout" }, "send").errorMessage).toContain("timeout");
  });
});

describe("buildSendRequest and buildMultipart", () => {
  it("builds the classic JSON request part", () => {
    const sendRequest = buildSendRequest({
      to: { email: "jane@x.nl", name: "Jane" },
      templateId: "Welkom",
      subject: "Hallo",
      placeholders: { firstName: "Jane" },
      businessKey: "bk",
    });
    expect(sendRequest).toEqual({
      variables: { BUSINESS_KEY: "bk", VAR_FIRST_NAME: "Jane", SUBJECT: "Hallo" },
      to: "Jane <jane@x.nl>",
    });
    const multipart = buildMultipart(sendRequest, "BOUNDARY");
    expect(multipart.contentType).toBe("multipart/form-data; boundary=BOUNDARY");
    expect(multipart.body).toBe(
      "--BOUNDARY\r\n" +
        'Content-Disposition: form-data; name="request"\r\n' +
        "Content-Type: application/json\r\n\r\n" +
        JSON.stringify(sendRequest) +
        "\r\n--BOUNDARY--\r\n"
    );
  });

  it("puts a rendered body in BODY next to SUBJECT", () => {
    expect(
      buildSendRequest({ to: { email: "jane@x.nl" }, templateId: "T", subject: "Hallo", placeholders: {}, body: "<p>Hi</p>" })
    ).toEqual({ variables: { SUBJECT: "Hallo", BODY: "<p>Hi</p>" }, to: "<jane@x.nl>" });
  });

  it("refuses a boundary that occurs in the content", () => {
    expect(() => buildMultipart({ variables: { A: "BOUNDARY" }, to: "<a@x.nl>" }, "BOUNDARY")).toThrow();
  });
});

describe("interpretSendReply", () => {
  it("returns a null message id on success", () => {
    expect(interpretSendReply(ok({ success: true, message: "sent", data: {} }))).toEqual({ messageId: null });
    expect(interpretSendReply(ok(""))).toEqual({ messageId: null });
  });

  it("maps success false to PROVIDER_REJECTED", () => {
    const error = errorOf(() => interpretSendReply(ok({ success: false, message: "Invalid recipient" })));
    expect(error.errorCode).toBe("PROVIDER_REJECTED");
    expect(error.errorMessage).toContain("Invalid recipient");
  });

  it("maps HTTP errors", () => {
    expect(errorOf(() => interpretSendReply({ status: 403, headers: {}, body: "" })).errorCode).toBe("PROVIDER_AUTH_FAILED");
  });
});

describe("sendTemplate", () => {
  it("looks up the template and posts the multipart request", () => {
    const { http, calls } = fakeHttp([ok(templates), ok({ success: true })]);
    const result = sendTemplate(
      http,
      config,
      { to: { email: "jane@x.nl" }, templateId: "Bevestiging", placeholders: { zaak: { nummer: "Z-1" } } },
      "B"
    );
    expect(result).toEqual({ messageId: null });
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toBe("https://mail.example.nl/wp-json/email/v1/get");
    expect(calls[1].method).toBe("POST");
    expect(calls[1].url).toBe("https://mail.example.nl/wp-json/email/v1/send/13");
    expect(calls[1].headers?.["Content-Type"]).toBe("multipart/form-data; boundary=B");
    expect(calls[1].body).toContain('{"variables":{"VAR_ZAAK_NUMMER":"Z-1"},"to":"<jane@x.nl>"}');
  });

  it("sends a rendered mail through the pass-through template", () => {
    const { http, calls } = fakeHttp([ok({ emails: [{ id: 7, post_title: "Doorgeef" }] }), ok({ success: true })]);
    const result = sendTemplate(
      http,
      config,
      { to: { email: "jane@x.nl" }, templateId: "Doorgeef", subject: "Hallo", placeholders: {}, body: "<p>Hi</p>" },
      "BOUNDARY-1"
    );
    expect(result).toEqual({ messageId: null });
    expect(calls[1].url).toBe("https://mail.example.nl/wp-json/email/v1/send/7");
    expect(calls[1].body).toContain('{"variables":{"SUBJECT":"Hallo","BODY":"<p>Hi</p>"},"to":"<jane@x.nl>"}');
  });

  it("does not send when the template lookup fails", () => {
    const { http, calls } = fakeHttp([{ status: 503, headers: {}, body: "" }]);
    const error = errorOf(() => sendTemplate(http, config, { to: { email: "a@x.nl" }, templateId: "Welkom", placeholders: {} }));
    expect(error.errorCode).toBe("PROVIDER_UNAVAILABLE");
    expect(calls).toHaveLength(1);
  });

  it("does not send to an unknown template", () => {
    const { http, calls } = fakeHttp([ok(templates)]);
    expect(errorOf(() => sendTemplate(http, config, { to: { email: "a@x.nl" }, templateId: "Nope", placeholders: {} })).errorCode).toBe(
      "PROVIDER_REJECTED"
    );
    expect(calls).toHaveLength(1);
  });

  it("maps a failed send", () => {
    const { http } = fakeHttp([ok(templates), { status: 401, headers: {}, body: { message: "Unauthorized" } }]);
    expect(errorOf(() => sendTemplate(http, config, { to: { email: "a@x.nl" }, templateId: "Welkom", placeholders: {} })).errorCode).toBe(
      "PROVIDER_AUTH_FAILED"
    );
  });
});
