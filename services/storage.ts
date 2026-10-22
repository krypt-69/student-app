import * as SQLite from 'expo-sqlite';
import { AttendanceRecord } from '../types';
import { generateStudentId } from '../utils/studentId';

const db = SQLite.openDatabaseSync('student_app.db');

export const initDatabase = (): void => {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      studentId TEXT NOT NULL,
      sessionId TEXT NOT NULL,
      courseCode TEXT NOT NULL,
      lecturerId TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      confirmed INTEGER DEFAULT 0
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS profile (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
};

export const saveProfile = (admissionNumber: string): void => {
  const shortId = generateStudentId(admissionNumber);
  db.runSync(
    `INSERT OR REPLACE INTO profile (key, value) VALUES ('admissionNumber', ?)`,
    [admissionNumber]
  );
  db.runSync(
    `INSERT OR REPLACE INTO profile (key, value) VALUES ('shortId', ?)`,
    [shortId]
  );
};

export const getProfile = (): { admissionNumber: string; shortId: string } | null => {
  const admission = db.getFirstSync<{ value: string }>(
    `SELECT value FROM profile WHERE key = 'admissionNumber'`
  );
  const short = db.getFirstSync<{ value: string }>(
    `SELECT value FROM profile WHERE key = 'shortId'`
  );
  if (!admission || !short) return null;
  return { admissionNumber: admission.value, shortId: short.value };
};

export const saveAttendance = (record: AttendanceRecord): void => {
  db.runSync(
    `INSERT OR IGNORE INTO attendance
     (id, studentId, sessionId, courseCode, lecturerId, timestamp, confirmed)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      record.studentId,
      record.sessionId,
      record.courseCode,
      record.lecturerId,
      record.timestamp,
      record.confirmed ? 1 : 0,
    ]
  );
};

export const getAllAttendance = (): AttendanceRecord[] => {
  const rows = db.getAllSync<any>(
    `SELECT * FROM attendance ORDER BY timestamp DESC`
  );
  return rows.map(r => ({ ...r, confirmed: r.confirmed === 1 }));
};

export const hasAttendedSession = (sessionId: string, studentId: string): boolean => {
  const row = db.getFirstSync<{ id: string }>(
    `SELECT id FROM attendance WHERE sessionId = ? AND studentId = ?`,
    [sessionId, studentId]
  );
  return !!row;
};
