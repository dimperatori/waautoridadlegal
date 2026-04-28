import fs from 'fs';
import path from 'path';

const PROCESSED_IDS_PATH = path.join(process.cwd(), 'processed_ids.json');

/**
 * Checks if a message ID has already been processed or is being processed.
 * Clean up old IDs to keep the file small (keeps last 100 IDs).
 */
export function isDuplicateMessage(msgId: string): boolean {
  try {
    let ids: string[] = [];
    if (fs.existsSync(PROCESSED_IDS_PATH)) {
      ids = JSON.parse(fs.readFileSync(PROCESSED_IDS_PATH, 'utf8'));
    }

    if (ids.includes(msgId)) {
      console.log(`[Idempotency] Duplicate message detected: ${msgId}. Ignoring.`);
      return true;
    }

    // Add new ID and keep only the last 100
    ids.push(msgId);
    if (ids.length > 100) {
      ids.shift();
    }

    fs.writeFileSync(PROCESSED_IDS_PATH, JSON.stringify(ids), 'utf8');
    return false;
  } catch (error) {
    console.error('[Idempotency] Error checking duplicates:', error);
    return false; // Fallback to allowing if check fails
  }
}
