import { financeApi } from './api.js'

const STORAGE_KEY = 'zayd.outbox.v1'
const listeners = new Set()
let flushing = false

function readAll() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.filter(item => item?.id && item?.payload) : []
  } catch {
    return []
  }
}

function writeAll(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // Device storage is full or blocked; the caller still shows the draft as unsynced.
  }
  emit()
}

function emit() {
  const snapshot = readAll()
  listeners.forEach(listener => listener(snapshot))
}

export function subscribeToOutbox(listener) {
  listeners.add(listener)
  listener(readAll())
  return () => listeners.delete(listener)
}

export function pendingDrafts() {
  return readAll()
}

export function queueTransaction(payload) {
  const entry = {
    id: crypto.randomUUID(),
    payload,
    created_at: new Date().toISOString(),
    label: payload.description || 'Transaction',
  }
  writeAll([...readAll(), entry])
  return entry
}

export function dropDraft(id) {
  writeAll(readAll().filter(entry => entry.id !== id))
}

export function clearOutbox() {
  writeAll([])
}

// Replays in order with the original idempotency_key, so the API cannot create a duplicate.
export async function flushOutbox() {
  if (flushing || !navigator.onLine) return { synced: 0, failed: 0, remaining: 0 }
  const entries = readAll()
  if (!entries.length) return { synced: 0, failed: 0, remaining: 0 }
  flushing = true
  let synced = 0
  let failed = 0
  try {
    for (const entry of entries) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await financeApi.createTransaction(entry.payload)
        writeAll(readAll().filter(item => item.id !== entry.id))
        synced += 1
      } catch (error) {
        if (error?.response) {
          // The server understood and rejected it: keep the draft visible with the reason.
          writeAll(readAll().map(item => (item.id === entry.id
            ? { ...item, error: error.response.data?.detail || 'The server rejected this draft.' }
            : item)))
          failed += 1
        } else {
          // Still offline or the backend is cold — stop and retry on the next connection.
          break
        }
      }
    }
  } finally {
    flushing = false
  }
  const remaining = readAll()
  return { synced, failed, remaining: remaining.length }
}
