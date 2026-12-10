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

import type { ActionInput, ContractCallInput } from "@valtimo/plugin-sdk";
import { action, httpRequest, log, onContractCall } from "@valtimo/plugin-sdk";
import { MailError } from "./errors.js";
import { fromSendMailProperties } from "./payload.js";
import { sendRendered, sendTemplateContract, toContractResult, trySend, type SendOutcome } from "./send.js";
import type { HttpClient } from "./wordpress.js";

const http: HttpClient = (call) => httpRequest.request(call);

function logged(configurationId: string, reference: unknown, outcome: SendOutcome): SendOutcome {
  if (outcome.ok) {
    log.info("WordPress mail sent", { configurationId, templateId: outcome.request.templateId, reference });
  } else {
    const level = outcome.cause instanceof MailError ? "warn" : "error";
    log[level]("WordPress mail not sent", {
      configurationId,
      reference,
      errorCode: outcome.error.errorCode,
      errorMessage: outcome.error.errorMessage,
    });
  }
  return outcome;
}

const referenceOf = (payload: unknown) => (payload as { reference?: unknown } | null)?.reference;

onContractCall("nl.gzac.mail@1", "send-template", (input: ContractCallInput) =>
  toContractResult(
    logged(input.configurationId, referenceOf(input.payload), sendTemplateContract(http, input.configuration, input.payload))
  )
);

onContractCall("nl.gzac.mail@1", "send-rendered", (input: ContractCallInput) =>
  toContractResult(
    logged(input.configurationId, referenceOf(input.payload), sendRendered(http, input.configuration, input.payload))
  )
);

action("send-mail", (input: ActionInput) =>
  toContractResult(
    logged(
      input.configurationId,
      undefined,
      trySend(http, input.configuration, () => fromSendMailProperties(input.properties, input.documentId))
    )
  )
);
