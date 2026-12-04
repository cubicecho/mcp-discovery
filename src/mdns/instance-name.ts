/**
 * Keeping an mDNS instance name within the one DNS label DNS-SD allows.
 */

import { createHash } from 'node:crypto';
import { INSTANCE_NAME_MAX_BYTES } from '../core/consts.ts';

/** How many hex characters of the full name's hash end a shortened name, keeping it unique. */
const HASH_CHARS = 6;

/** What separates a shortened name from its hash. */
const CUT_MARK = '~';

/**
 * The UTF-8 length of a string.
 *
 * @param text - Any text.
 * @returns Its length in bytes.
 */
function byteLength(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

/**
 * Throws unless a name fits in one DNS label.
 *
 * @param name - An instance name.
 * @throws If it is empty or longer than `INSTANCE_NAME_MAX_BYTES` in UTF-8.
 */
export function assertInstanceName(name: string): void {
  const bytes = byteLength(name);
  const isOutOfRange = bytes === 0 || bytes > INSTANCE_NAME_MAX_BYTES;
  if (isOutOfRange) {
    throw new Error(
      `the instance name "${name}" is ${bytes} bytes; it must be 1 to ${INSTANCE_NAME_MAX_BYTES} (fitInstanceName shortens one)`,
    );
  }
}

/**
 * A name that fits in one DNS label: the name itself when it does, or else its start, `~` and 6 hex characters of
 * its hash, so two long names that start alike stay apart.
 *
 * @param name - The instance name wanted, e.g. `MCP Router on nas: w/a-long-workspace-name`.
 * @returns At most `INSTANCE_NAME_MAX_BYTES` bytes, cut between characters, never inside one.
 */
export function fitInstanceName(name: string): string {
  if (byteLength(name) <= INSTANCE_NAME_MAX_BYTES) {
    return name;
  }
  const suffix = `${CUT_MARK}${createHash('sha256').update(name).digest('hex').slice(0, HASH_CHARS)}`;
  const room = INSTANCE_NAME_MAX_BYTES - byteLength(suffix);
  let start = '';
  for (const character of name) {
    if (byteLength(start + character) > room) {
      break;
    }
    start += character;
  }
  return `${start}${suffix}`;
}
