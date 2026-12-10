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

import { invalid, unsupported } from "./errors.js";
import { bestEffortName, parseAddressList, validateRecipient, type Recipient } from "./recipients.js";
import type { SendTemplateRequest } from "./wordpress.js";

const SEND_RENDERED_FIELDS = new Set([
  "to",
  "cc",
  "bcc",
  "replyTo",
  "from",
  "subject",
  "html",
  "text",
  "attachments",
  "reference",
]);

const UNSUPPORTED_FIELDS = ["cc", "bcc", "replyTo", "from", "attachments"];

const SEND_TEMPLATE_FIELDS = new Set([
  "to",
  "cc",
  "bcc",
  "replyTo",
  "from",
  "subject",
  "templateId",
  "placeholders",
  "attachments",
  "reference",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSet(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw invalid(`${field} must be a string`);
  return value;
}

function requiredString(value: unknown, field: string): string {
  const text = optionalString(value, field)?.trim();
  if (!text) throw invalid(`${field} is required`);
  return text;
}

function contractRecipient(value: unknown): Recipient {
  if (!Array.isArray(value) || value.length === 0) throw invalid("to must hold one recipient");
  if (value.length > 1) throw unsupported("more than one to recipient");
  const entry = value[0];
  if (!isPlainObject(entry) || typeof entry.email !== "string") throw invalid("to[0].email is required");
  for (const key of Object.keys(entry)) {
    if (key !== "email" && key !== "name") throw unsupported(`field to[0].${key}`);
  }
  const name = bestEffortName(optionalString(entry.name, "to[0].name"));
  return validateRecipient(name ? { email: entry.email, name } : { email: entry.email }, "to[0]");
}

function rejectUnhonouredFields(payload: Record<string, unknown>, allowed: Set<string>): void {
  for (const key of Object.keys(payload)) {
    if (!allowed.has(key)) throw unsupported(`field ${key}`);
  }
  for (const field of UNSUPPORTED_FIELDS) {
    if (isSet(payload[field])) throw unsupported(field);
  }
}

/** `nl.gzac.mail@1` / `send-template` payload → send request. Rejects what WordPress mail cannot honour. */
export function fromSendTemplatePayload(payload: unknown): SendTemplateRequest {
  if (!isPlainObject(payload)) throw invalid("payload must be an object");
  rejectUnhonouredFields(payload, SEND_TEMPLATE_FIELDS);
  const placeholders = payload.placeholders ?? {};
  if (!isPlainObject(placeholders)) throw invalid("placeholders must be an object");
  const subject = optionalString(payload.subject, "subject");
  const reference = optionalString(payload.reference, "reference");
  return {
    to: contractRecipient(payload.to),
    templateId: requiredString(payload.templateId, "templateId"),
    ...(subject ? { subject } : {}),
    placeholders,
    ...(reference ? { reference } : {}),
  };
}

/** Plain text as HTML: escaped, newlines as `<br>`. */
export function textToHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\r\n|\r|\n/g, "<br>");
}

/**
 * `nl.gzac.mail@1` / `send-rendered` payload → send request through the pass-through template
 * `templateName`: subject in `SUBJECT`, body in `BODY`.
 */
export function fromSendRenderedPayload(payload: unknown, templateName: string): SendTemplateRequest {
  if (!isPlainObject(payload)) throw invalid("payload must be an object");
  rejectUnhonouredFields(payload, SEND_RENDERED_FIELDS);
  const html = optionalString(payload.html, "html");
  const text = optionalString(payload.text, "text");
  if (html !== undefined && text !== undefined) throw unsupported("text next to html");
  if (html === undefined && text === undefined) throw invalid("html or text is required");
  const reference = optionalString(payload.reference, "reference");
  return {
    to: contractRecipient(payload.to),
    templateId: templateName,
    subject: requiredString(payload.subject, "subject"),
    placeholders: {},
    body: html ?? textToHtml(text as string),
    ...(reference ? { reference } : {}),
  };
}

export function parsePlaceholders(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (isPlainObject(value)) return value;
  if (typeof value !== "string") throw invalid("placeholders must be a JSON object");
  if (value.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw invalid("placeholders is not valid JSON");
  }
  if (!isPlainObject(parsed)) throw invalid("placeholders must be a JSON object");
  return parsed;
}

/** Direct `send-mail` action properties → send request. */
export function fromSendMailProperties(properties: Record<string, unknown>, documentId?: string): SendTemplateRequest {
  const toText = requiredString(properties.to, "to");
  const recipients = parseAddressList(toText);
  if (recipients.length === 0) throw invalid("to is required");
  if (recipients.length > 1) throw unsupported("more than one to recipient");
  const subject = optionalString(properties.subject, "subject")?.trim();
  return {
    to: validateRecipient(recipients[0], "to"),
    templateId: requiredString(properties.templateId, "templateId"),
    ...(subject ? { subject } : {}),
    placeholders: parsePlaceholders(properties.placeholders),
    ...(documentId ? { businessKey: documentId } : {}),
  };
}
