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

import { unsupported } from "./errors.js";

export type VariableValue = string | number | boolean;

/** WordPress mail placeholder keys allow only uppercase letters and underscores. */
export function toVariableKey(placeholderKey: string): string {
  const snakeCase = placeholderKey.replace(/([a-z])([A-Z]+)/g, "$1_$2");
  return snakeCase.toUpperCase().replace(/[^A-Z_]/g, "_");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(
  prefix: string,
  path: string,
  placeholders: Record<string, unknown>,
  into: Record<string, VariableValue>
): void {
  for (const [rawKey, value] of Object.entries(placeholders)) {
    const key = `${prefix}${toVariableKey(rawKey)}`;
    const fieldPath = `${path}.${rawKey}`;
    if (value === null || value === undefined) continue;
    if (isPlainObject(value)) {
      flatten(`${key}_`, fieldPath, value, into);
    } else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      into[key] = value;
    } else {
      throw unsupported(`list values (${fieldPath})`);
    }
  }
}

export function flattenPlaceholders(
  placeholders: Record<string, unknown>,
  prefix = "",
  path = "placeholders"
): Record<string, VariableValue> {
  const variables: Record<string, VariableValue> = {};
  flatten(prefix, path, placeholders, variables);
  return variables;
}

/**
 * Mirrors the classic plugin: placeholders go under `var` (so `naam` becomes `VAR_NAAM`), the
 * business key becomes `BUSINESS_KEY`, and a non-empty subject becomes `SUBJECT`. A rendered body
 * (`send-rendered`) becomes `BODY`.
 */
export function buildVariables(
  placeholders: Record<string, unknown>,
  subject?: string,
  businessKey?: string,
  body?: string
): Record<string, VariableValue> {
  const variables: Record<string, VariableValue> = {};
  if (businessKey) variables["BUSINESS_KEY"] = businessKey;
  Object.assign(variables, flattenPlaceholders(placeholders, "VAR_"));
  if (subject) variables["SUBJECT"] = subject;
  if (body !== undefined) variables["BODY"] = body;
  return variables;
}
