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


import { runMailConformance, runMailProvidesCheck } from "@valtimo/plugin-contracts/testing";
import { describe } from "vitest";
import manifest from "../manifest.json";
import { sendRendered, sendTemplateContract, toContractResult } from "../src/send.js";
import type { HttpCall, HttpReply } from "../src/wordpress.js";

const configuration = { baseUrl: "https://mail.example.nl", renderedTemplateName: "Opgemaakte e-mail" };

const http = (call: HttpCall): HttpReply =>
  call.method === "GET"
    ? {
        status: 200,
        headers: {},
        body: {
          success: true,
          emails: [
            { id: 7, post_title: "Opgemaakte e-mail" },
            { id: 8, post_title: "application-received" },
          ],
        },
      }
    : { status: 200, headers: {}, body: { success: true } };

describe("nl.gzac.mail@1", () => {
  runMailProvidesCheck(manifest);

  runMailConformance({
    operation: "send-rendered",
    capabilities: ["html", "text"],
    call: (payload) => toContractResult(sendRendered(http, configuration, payload)),
  });

  runMailConformance({
    operation: "send-template",
    // Nested objects become VAR_A_B; lists have no WordPress variable form.
    capabilities: ["subject", "placeholders"],
    call: (payload) => toContractResult(sendTemplateContract(http, configuration, payload)),
  });
});
