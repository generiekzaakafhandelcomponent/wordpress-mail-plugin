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

import { MailError, invalidConfiguration } from "./errors.js";
import { formatTo, type Recipient } from "./recipients.js";
import { buildVariables, type VariableValue } from "./variables.js";

export interface HttpCall {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

export interface HttpReply {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

export type HttpClient = (call: HttpCall) => HttpReply;

export interface WordpressMailConfiguration {
  baseUrl: string;
  renderedTemplateName?: string;
}

export interface SendTemplateRequest {
  to: Recipient;
  templateId: string;
  subject?: string;
  placeholders: Record<string, unknown>;
  body?: string;
  businessKey?: string;
  reference?: string;
}

export interface SendResult {
  messageId: string | null;
}

export interface EmailTemplate {
  id: string;
  postTitle: string;
}

const LOOKUP_TIMEOUT_MS = 10_000;
const SEND_TIMEOUT_MS = 15_000;
const MAX_PROVIDER_MESSAGE = 200;

export function readConfiguration(configuration: Record<string, unknown>): WordpressMailConfiguration {
  const baseUrl = configuration.baseUrl;
  if (typeof baseUrl !== "string" || baseUrl.trim() === "") {
    throw new MailError("INVALID_CONFIGURATION", "The plugin configuration has no base URL");
  }
  const renderedTemplateName = configuration.renderedTemplateName;
  return typeof renderedTemplateName === "string" && renderedTemplateName.trim() !== ""
    ? { baseUrl: baseUrl.trim(), renderedTemplateName: renderedTemplateName.trim() }
    : { baseUrl: baseUrl.trim() };
}

/** Template that `send-rendered` sends through: subject in `SUBJECT`, body in `BODY`. */
export function requireRenderedTemplateName(configuration: Record<string, unknown>): string {
  const name = readConfiguration(configuration).renderedTemplateName;
  if (!name) {
    throw invalidConfiguration(
      "The plugin configuration has no default template: set 'Default template' (renderedTemplateName) to a WordPress template that uses SUBJECT and BODY"
    );
  }
  return name;
}

/** Appends path segments to the base URL, keeping any path it already has (like the classic RestClient). */
export function endpoint(baseUrl: string, ...segments: string[]): string {
  return `${baseUrl.replace(/\/+$/, "")}/${segments.map(encodeURIComponent).join("/")}`;
}

function providerMessage(body: unknown): string | undefined {
  if (typeof body === "object" && body !== null) {
    const record = body as Record<string, unknown>;
    const message = typeof record.message === "string" ? record.message : record.error;
    if (typeof message === "string" && message.trim() !== "") {
      return message.trim().slice(0, MAX_PROVIDER_MESSAGE);
    }
  }
  return undefined;
}

export function mapHttpError(status: number, body: unknown, operation: string): MailError {
  const detail = providerMessage(body);
  const message = `WordPress mail ${operation} failed with HTTP ${status}${detail ? `: ${detail}` : ""}`;
  if (status === 401 || status === 403) return new MailError("PROVIDER_AUTH_FAILED", message);
  if (status >= 400 && status < 500) return new MailError("PROVIDER_REJECTED", message);
  return new MailError("PROVIDER_UNAVAILABLE", message);
}

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

export function parseTemplates(body: unknown): EmailTemplate[] {
  const emails = (body as { emails?: unknown } | null)?.emails;
  if (!Array.isArray(emails)) {
    throw new MailError("PROVIDER_UNAVAILABLE", "WordPress mail returned an unexpected template list");
  }
  return emails
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .filter((e) => (typeof e.id === "string" || typeof e.id === "number") && typeof e.post_title === "string")
    .map((e) => ({ id: String(e.id), postTitle: e.post_title as string }));
}

/** The classic plugin matches the template title; an exact id is accepted as well. */
export function findTemplateId(templates: EmailTemplate[], templateId: string): string {
  const byTitle = templates.find((t) => t.postTitle === templateId);
  if (byTitle) return byTitle.id;
  const byId = templates.find((t) => t.id === templateId);
  if (byId) return byId.id;
  throw new MailError("PROVIDER_REJECTED", `No WordPress mail template found with name '${templateId}'`);
}

export function fetchTemplates(http: HttpClient, config: WordpressMailConfiguration): EmailTemplate[] {
  const reply = http({
    method: "GET",
    url: endpoint(config.baseUrl, "wp-json", "email", "v1", "get"),
    headers: { Accept: "application/json" },
    timeoutMs: LOOKUP_TIMEOUT_MS,
  });
  if (!isSuccess(reply.status)) throw mapHttpError(reply.status, reply.body, "template lookup");
  return parseTemplates(reply.body);
}

export interface EmailSendRequest {
  variables: Record<string, VariableValue>;
  to: string;
}

export function buildSendRequest(request: SendTemplateRequest): EmailSendRequest {
  return {
    variables: buildVariables(request.placeholders, request.subject, request.businessKey, request.body),
    to: formatTo(request.to),
  };
}

export function newBoundary(): string {
  return `----valtimo-wordpress-mail-${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
}

/** multipart/form-data with one JSON part named `request`, as the classic plugin sends it. */
export function buildMultipart(sendRequest: EmailSendRequest, boundary: string): { contentType: string; body: string } {
  const json = JSON.stringify(sendRequest);
  if (json.includes(boundary)) throw new Error("Multipart boundary occurs in the request");
  const body =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="request"\r\n` +
    `Content-Type: application/json\r\n` +
    `\r\n` +
    `${json}\r\n` +
    `--${boundary}--\r\n`;
  return { contentType: `multipart/form-data; boundary=${boundary}`, body };
}

export function interpretSendReply(reply: HttpReply): SendResult {
  if (!isSuccess(reply.status)) throw mapHttpError(reply.status, reply.body, "send");
  const body = reply.body;
  if (typeof body === "object" && body !== null && (body as { success?: unknown }).success === false) {
    const detail = providerMessage(body);
    throw new MailError("PROVIDER_REJECTED", `WordPress mail did not send the mail${detail ? `: ${detail}` : ""}`);
  }
  // WordPress mail returns no message id.
  return { messageId: null };
}

export function sendTemplate(
  http: HttpClient,
  config: WordpressMailConfiguration,
  request: SendTemplateRequest,
  boundary: string = newBoundary()
): SendResult {
  const wordpressTemplateId = findTemplateId(fetchTemplates(http, config), request.templateId);
  const multipart = buildMultipart(buildSendRequest(request), boundary);
  const reply = http({
    method: "POST",
    url: endpoint(config.baseUrl, "wp-json", "email", "v1", "send", wordpressTemplateId),
    headers: { "Content-Type": multipart.contentType, Accept: "application/json" },
    body: multipart.body,
    timeoutMs: SEND_TIMEOUT_MS,
  });
  return interpretSendReply(reply);
}
