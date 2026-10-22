export type AttendanceStatus = 'idle' | 'scanning' | 'detected' | 'confirmed' | 'error';

export interface DetectedSession {
  sessionId: string;
  courseCode: string;
  lecturerId: string;
  timestamp: string;
  rssi: number;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  sessionId: string;
  courseCode: string;
  lecturerId: string;
  timestamp: string;
  confirmed: boolean;
}

export interface BLEPacket {
  sessionId: string;
  courseCode: string;
  lecturerId: string;
  timestamp: string;
  hopCount: number;
  ttl: number;
  packetId: string;
}
