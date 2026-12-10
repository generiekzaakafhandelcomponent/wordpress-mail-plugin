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
import manifest from "../manifest.json";

describe("manifest", () => {
  it("provides send-rendered and send-template of nl.gzac.mail@1", () => {
    expect(manifest.provides).toHaveLength(1);
    expect(manifest.provides[0].contract).toBe("nl.gzac.mail@1");
    expect(manifest.provides[0].operations.map((o) => o.key)).toEqual(["send-rendered", "send-template"]);
  });

  it("has an optional renderedTemplateName configuration property", () => {
    expect(manifest.configurationSchema.properties.renderedTemplateName.type).toBe("string");
    expect(manifest.configurationSchema.required).not.toContain("renderedTemplateName");
  });

  it("has the same translation keys in en and nl", () => {
    expect(Object.keys(manifest.translations.nl).sort()).toEqual(Object.keys(manifest.translations.en).sort());
    expect(manifest.translations.en["config.renderedTemplateName.label"]).toBeTruthy();
    expect(manifest.translations.en["contracts.nl.gzac.mail@1.operations.send-rendered.title"]).toBeTruthy();
  });
});
