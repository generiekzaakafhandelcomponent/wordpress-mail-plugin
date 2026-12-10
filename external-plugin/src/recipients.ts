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

import { invalid } from "./errors.js";

export interface Recipient {
  email: string;
  name?: string;
}

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+$/;
// WordPress receives "Name <email>": these would break that format.
const FORBIDDEN_IN_NAME = /[<>",;\u0000-\u001f\u007f]/;

/** Contract names are best-effort: one WordPress cannot carry in `Name <email>` is left out instead of failing the mail. */
export function bestEffortName(name: string | undefined): string | undefined {
  const trimmed = name?.trim();
  return trimmed && !FORBIDDEN_IN_NAME.test(trimmed) ? trimmed : undefined;
}

export function validateRecipient(recipient: Recipient, field: string): Recipient {
  const email = recipient.email.trim();
  if (!EMAIL.test(email)) {
    throw invalid(`${field} has an invalid e-mail address`);
  }
  const name = recipient.name?.trim();
  if (name && FORBIDDEN_IN_NAME.test(name)) {
    throw invalid(`${field} has a name with characters WordPress mail cannot handle (< > " , ; or control characters)`);
  }
  return name ? { email, name } : { email };
}

/** Splits `a@x.nl, "B" <b@y.nl>; c@z.nl` on commas and semicolons outside quotes and angle brackets. */
export function splitAddressList(value: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inQuotes = false;
  let inAngle = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "\\" && inQuotes && i + 1 < value.length) {
      current += ch + value[++i];
      continue;
    }
    if (ch === '"' && !inAngle) inQuotes = !inQuotes;
    else if (ch === "<" && !inQuotes) inAngle = true;
    else if (ch === ">" && !inQuotes) inAngle = false;
    if ((ch === "," || ch === ";") && !inQuotes && !inAngle) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

export function parseAddress(entry: string): Recipient {
  const match = /^(.*)<([^<>]*)>$/.exec(entry.trim());
  if (!match) return { email: entry.trim() };
  let name = match[1].trim();
  if (name.length >= 2 && name.startsWith('"') && name.endsWith('"')) {
    name = name.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  return name ? { email: match[2].trim(), name } : { email: match[2].trim() };
}

export function parseAddressList(value: string): Recipient[] {
  return splitAddressList(value).map(parseAddress);
}

/** Same shape as the classic plugin's `to` field: `Name <email>`. */
export function formatTo(recipient: Recipient): string {
  return recipient.name ? `${recipient.name} <${recipient.email}>` : `<${recipient.email}>`;
}
