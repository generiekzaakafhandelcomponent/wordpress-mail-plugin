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


import { toErrorResult, type ErrorResult } from "./errors.js";
import { fromSendRenderedPayload, fromSendTemplatePayload } from "./payload.js";
import {
  readConfiguration,
  requireRenderedTemplateName,
  sendTemplate,
  type HttpClient,
  type SendResult,
  type SendTemplateRequest,
} from "./wordpress.js";

export type SendOutcome =
  | { ok: true; result: SendResult; request: SendTemplateRequest }
  | { ok: false; error: ErrorResult; cause: unknown };

/** Builds and sends one mail; every failure becomes an error result. No SDK calls, so tests run it in Node. */
export function trySend(
  http: HttpClient,
  configuration: Record<string, unknown>,
  build: () => SendTemplateRequest
): SendOutcome {
  try {
    const request = build();
    return { ok: true, result: sendTemplate(http, readConfiguration(configuration), request), request };
  } catch (e) {
    return { ok: false, error: toErrorResult(e), cause: e };
  }
}

export function sendRendered(http: HttpClient, configuration: Record<string, unknown>, payload: unknown): SendOutcome {
  return trySend(http, configuration, () => fromSendRenderedPayload(payload, requireRenderedTemplateName(configuration)));
}

export function sendTemplateContract(http: HttpClient, configuration: Record<string, unknown>, payload: unknown): SendOutcome {
  return trySend(http, configuration, () => fromSendTemplatePayload(payload));
}

export function toContractResult(outcome: SendOutcome): { status: "completed"; result: SendResult } | ErrorResult {
  return outcome.ok ? { status: "completed", result: outcome.result } : outcome.error;
}
