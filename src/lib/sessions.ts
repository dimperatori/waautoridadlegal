import fs from 'fs';
import path from 'path';

const SESSIONS_PATH = path.join(process.cwd(), 'sessions.json');

/**
 * ChatSlots Interface matching User requirements
 */
export interface UserSession {
  phone: string;
  lastUpdate: string;
  work_status: string | null;
  needs_license_for_work: boolean | null;
  rate: string | null;
  city: string | null;
  city_real: string | null;
  citation_date: string | null;
  citation_time: string | null;
  priors: string | null;
  priors_details: string | null;
  concerns: string | null;
  main_concern: string | null;
  currentConcernIndex: number | null;
  calculated_price: number | null;
  chosen_quota: string | null;
  dependents: boolean | null;
  income_data: string | null;
  has_citation: boolean | null;
  contact_date_time: string | null;
  name: string | null;
}

export const DEFAULT_SESSION_DATA: Omit<UserSession, 'phone' | 'lastUpdate'> = {
  work_status: null,
  needs_license_for_work: null,
  rate: null,
  city: null,
  city_real: null,
  citation_date: null,
  citation_time: null,
  priors: null,
  priors_details: null,
  concerns: null,
  main_concern: null,
  currentConcernIndex: null,
  calculated_price: null,
  chosen_quota: null,
  dependents: null,
  income_data: null,
  has_citation: null,
  contact_date_time: null,
  name: null
};

export interface AllSessions {
  [phone: string]: UserSession;
}

/**
 * Loads all sessions from the JSON file
 */
function loadAllSessions(): AllSessions {
  try {
    if (!fs.existsSync(SESSIONS_PATH)) {
      return {};
    }
    const data = fs.readFileSync(SESSIONS_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error loading sessions:', error);
    return {};
  }
}

/**
 * Saves all sessions to the JSON file
 */
function saveAllSessions(sessions: AllSessions): void {
  try {
    fs.writeFileSync(SESSIONS_PATH, JSON.stringify(sessions, null, 2), 'utf8');
  } catch (error) {
    console.error('Error saving sessions:', error);
  }
}

/**
 * Internal helper to ensure strict key order in the JSON file
 */
function createSessionObject(phone: string, lastUpdate: string, data: Partial<UserSession>): UserSession {
  return {
    phone,
    lastUpdate,
    work_status: data.work_status !== undefined ? data.work_status : null,
    needs_license_for_work: data.needs_license_for_work !== undefined ? data.needs_license_for_work : null,
    rate: data.rate !== undefined ? data.rate : null,
    city: data.city !== undefined ? data.city : null,
    city_real: data.city_real !== undefined ? data.city_real : null,
    citation_date: data.citation_date !== undefined ? data.citation_date : null,
    citation_time: data.citation_time !== undefined ? data.citation_time : null,
    priors: data.priors !== undefined ? data.priors : null,
    priors_details: data.priors_details !== undefined ? data.priors_details : null,
    concerns: data.concerns !== undefined ? data.concerns : null,
    main_concern: data.main_concern !== undefined ? data.main_concern : null,
    currentConcernIndex: data.currentConcernIndex !== undefined ? data.currentConcernIndex : null,
    calculated_price: data.calculated_price !== undefined ? data.calculated_price : null,
    chosen_quota: data.chosen_quota !== undefined ? data.chosen_quota : null,
    dependents: data.dependents !== undefined ? data.dependents : null,
    income_data: data.income_data !== undefined ? data.income_data : null,
    has_citation: data.has_citation !== undefined ? data.has_citation : null,
    contact_date_time: data.contact_date_time !== undefined ? data.contact_date_time : null,
    name: data.name !== undefined ? data.name : null,
  };
}

/**
 * Retrieves a session for a specific user. 
 * Creates a new one if it doesn't exist.
 * Resets case-specific slots if the session is stale (> 15 mins).
 */
export function getSession(userId: string): UserSession {
  const normalizedId = userId.replace(/\D/g, '');
  const sessions = loadAllSessions();
  const session = sessions[normalizedId];
  
  if (session) {
    const lastUpdateTs = new Date(session.lastUpdate).getTime();
    const now = new Date().getTime();
    const expiryTime = 15 * 60 * 1000; // 15 mins for testing/fresh start

    if (now - lastUpdateTs > expiryTime) {
      console.log(`[Sessions] Session for ${normalizedId} is stale. Resetting case slots.`);
      // Keep identity (name), reset everything else
      return createSessionObject(normalizedId, new Date().toISOString(), { name: session.name });
    }
    // Ensure all fields exist and in order, and SAVE to normalize the file if needed
    const normalized = createSessionObject(session.phone || normalizedId, session.lastUpdate, session);
    if (JSON.stringify(normalized) !== JSON.stringify(session)) {
      sessions[normalizedId] = normalized;
      saveAllSessions(sessions);
    }
    return normalized;
  }
  
  const newSession = createSessionObject(normalizedId, new Date().toISOString(), {});
  sessions[normalizedId] = newSession;
  saveAllSessions(sessions);
  return newSession;
}

/**
 * Updates a session for a specific user
 */
export function updateSession(userId: string, updates: Partial<UserSession>): UserSession {
  const normalizedId = userId.replace(/\D/g, '');
  const sessions = loadAllSessions();
  const current = sessions[normalizedId] || {};

  const updated = createSessionObject(
    normalizedId, 
    new Date().toISOString(), 
    { ...current, ...updates }
  );

  sessions[normalizedId] = updated;
  saveAllSessions(sessions);
  return updated;
}

/**
 * Deletes a session for a specific user
 */
export function deleteSession(userId: string): void {
  const normalizedId = userId.replace(/\D/g, '');
  const sessions = loadAllSessions();
  if (sessions[normalizedId]) {
    delete sessions[normalizedId];
    saveAllSessions(sessions);
  }
}

/**
 * Wipes all sessions from the system
 */
export function clearAllSessions(): void {
  saveAllSessions({});
}
