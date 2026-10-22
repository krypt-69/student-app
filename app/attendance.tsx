import {
  View, Text, StyleSheet, TouchableOpacity,
  StatusBar, PermissionsAndroid, Platform, Animated
} from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { Colors } from '../constants/colors';
import { generateId } from '../services/ble';
import { saveAttendance, hasAttendedSession, getProfile } from '../services/storage';
import { startAdvertising, stopAdvertising } from '../modules/expo-ble-advertiser';

export default function AttendanceScreen() {
  const { sessionId, courseCode, lecturerId, studentId } =
    useLocalSearchParams<{
      sessionId: string;
      courseCode: string;
      lecturerId: string;
      studentId: string;
    }>();

  const [status, setStatus]       = useState<'confirming' | 'sending' | 'success' | 'duplicate'>('confirming');
  const [countdown, setCountdown] = useState(10);
  const [advLog, setAdvLog]       = useState('Preparing...');
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const countAnim = useRef(new Animated.Value(1)).current;

  const profile = getProfile();
  const admissionNumber = profile?.admissionNumber ?? studentId;

  useEffect(() => {
    if (hasAttendedSession(sessionId, studentId)) {
      setStatus('duplicate');
      return;
    }
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        // Pulse animation on each tick
        Animated.sequence([
          Animated.timing(countAnim, { toValue: 1.2, duration: 150, useNativeDriver: true }),
          Animated.timing(countAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
        ]).start();

        if (prev <= 1) {
          clearInterval(timerRef.current!);
          handleConfirm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      stopAdvertising().catch(() => {});
    };
  }, []);

  const handleConfirm = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (hasAttendedSession(sessionId, studentId)) {
      setStatus('duplicate');
      return;
    }
    setStatus('sending');
    setAdvLog('Saving attendance...');

    saveAttendance({
      id: generateId(16),
      studentId,
      sessionId,
      courseCode,
      lecturerId,
      timestamp: new Date().toISOString(),
      confirmed: true,
    });

    const shortStudent = studentId.substring(0, 4);
    const shortSession = sessionId.split('-')[0].substring(0, 4);
    const payload = `${shortStudent}|${shortSession}`;

    try {
      if (Platform.OS === 'android') {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE);
      }
      setAdvLog('Sending to lecturer...');
      await startAdvertising(payload, 'S', 'S');
      setTimeout(async () => {
        await stopAdvertising().catch(() => {});
        setStatus('success');
      }, 20000);
    } catch (e: any) {
      setAdvLog(`Note: ${e.message}`);
      setStatus('success');
    }
  };

  const handleCancel = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    stopAdvertising().catch(() => {});
    router.back();
  };

  const handleDone = () => {
    stopAdvertising().catch(() => {});
    router.replace('/(tabs)');
  };

  // ── DUPLICATE ──────────────────────────────────────────
  if (status === 'duplicate') {
    return (
      <View style={[styles.container, { backgroundColor: '#FFF8E1' }]}>
        <StatusBar backgroundColor={Colors.warning} barStyle="dark-content" />
        <View style={[styles.iconCircle, { backgroundColor: Colors.warning }]}>
          <Text style={styles.iconText}>⚠️</Text>
        </View>
        <Text style={styles.bigTitle}>Already Recorded</Text>
        <Text style={styles.subtitle}>
          Your attendance for {courseCode} has already been marked in this session.
        </Text>
        <View style={styles.infoCard}>
          <Text style={styles.infoLabel}>Course</Text>
          <Text style={styles.infoValue}>{courseCode}</Text>
        </View>
        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: Colors.warning }]} onPress={handleDone}>
          <Text style={styles.primaryBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── SENDING ────────────────────────────────────────────
  if (status === 'sending') {
    return (
      <View style={[styles.container, { backgroundColor: '#E8F5E9' }]}>
        <StatusBar backgroundColor={Colors.success} barStyle="dark-content" />
        <View style={[styles.iconCircle, { backgroundColor: Colors.success }]}>
          <Text style={styles.iconText}>📡</Text>
        </View>
        <Text style={styles.bigTitle}>Sending...</Text>
        <Text style={styles.subtitle}>
          Stay near the lecturer's device for a few seconds
        </Text>
        <View style={styles.sendingDots}>
          <Text style={styles.sendingLog}>{advLog}</Text>
        </View>
      </View>
    );
  }

  // ── SUCCESS ────────────────────────────────────────────
  if (status === 'success') {
    return (
      <View style={[styles.container, { backgroundColor: '#E8F5E9' }]}>
        <StatusBar backgroundColor={Colors.success} barStyle="dark-content" />
        <View style={[styles.successCircle]}>
          <Text style={styles.checkIcon}>✓</Text>
        </View>
        <Text style={styles.bigTitle}>Attendance Confirmed!</Text>
        <Text style={styles.subtitle}>
          You have been marked present for today's session
        </Text>

        <View style={styles.detailCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Course</Text>
            <Text style={styles.detailValue}>{courseCode}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Lecturer</Text>
            <Text style={styles.detailValue}>{lecturerId}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Student</Text>
            <Text style={styles.detailValue}>{admissionNumber}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date</Text>
            <Text style={styles.detailValue}>
              {new Date().toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short' })}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Time</Text>
            <Text style={styles.detailValue}>
              {new Date().toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={handleDone}>
          <Text style={styles.primaryBtnText}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── CONFIRMING ─────────────────────────────────────────
  return (
    <View style={styles.container}>
      <StatusBar backgroundColor={Colors.success} barStyle="light-content" />

      <View style={styles.confirmHeader}>
        <Text style={styles.confirmHeaderText}>Session Detected</Text>
      </View>

      <View style={styles.confirmBody}>
        {/* Countdown */}
        <Animated.View style={[styles.countdownCircle, { transform: [{ scale: countAnim }] }]}>
          <Text style={styles.countdownNumber}>{countdown}</Text>
          <Text style={styles.countdownSub}>seconds</Text>
        </Animated.View>

        <Text style={styles.confirmTitle}>Confirm Attendance</Text>
        <Text style={styles.confirmSub}>
          Auto-confirming in {countdown}s — or tap below
        </Text>

        {/* Session Details */}
        <View style={styles.sessionCard}>
          <View style={styles.sessionRow}>
            <Text style={styles.sessionIcon}>📚</Text>
            <View>
              <Text style={styles.sessionLabel}>Course</Text>
              <Text style={styles.sessionValue}>{courseCode}</Text>
            </View>
          </View>
          <View style={styles.sessionDivider} />
          <View style={styles.sessionRow}>
            <Text style={styles.sessionIcon}>👨‍🏫</Text>
            <View>
              <Text style={styles.sessionLabel}>Lecturer</Text>
              <Text style={styles.sessionValue}>{lecturerId}</Text>
            </View>
          </View>
          <View style={styles.sessionDivider} />
          <View style={styles.sessionRow}>
            <Text style={styles.sessionIcon}>🎓</Text>
            <View>
              <Text style={styles.sessionLabel}>Student</Text>
              <Text style={styles.sessionValue}>{admissionNumber}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
          <Text style={styles.confirmBtnText}>✓  Confirm Now</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.cancelLink} onPress={handleCancel}>
          <Text style={styles.cancelLinkText}>Not my session — Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.background, alignItems: 'center' },
  confirmHeader:    { width: '100%', backgroundColor: Colors.success, padding: 16, paddingTop: 48, alignItems: 'center' },
  confirmHeaderText:{ fontSize: 16, fontWeight: '700', color: Colors.surface, letterSpacing: 1 },
  confirmBody:      { flex: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 32, gap: 16 },
  countdownCircle:  { width: 110, height: 110, borderRadius: 55, backgroundColor: Colors.success, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  countdownNumber:  { fontSize: 44, fontWeight: '800', color: Colors.surface, lineHeight: 50 },
  countdownSub:     { fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  confirmTitle:     { fontSize: 22, fontWeight: '800', color: Colors.textPrimary },
  confirmSub:       { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  sessionCard:      { width: '100%', backgroundColor: Colors.surface, borderRadius: 14, padding: 16, elevation: 2, gap: 12 },
  sessionRow:       { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sessionIcon:      { fontSize: 22 },
  sessionLabel:     { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },
  sessionValue:     { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  sessionDivider:   { height: 1, backgroundColor: Colors.border },
  confirmBtn:       { width: '100%', backgroundColor: Colors.success, borderRadius: 12, padding: 16, alignItems: 'center', elevation: 3 },
  confirmBtnText:   { color: Colors.surface, fontSize: 17, fontWeight: '800' },
  cancelLink:       { padding: 10 },
  cancelLinkText:   { color: Colors.textSecondary, fontSize: 14 },
  iconCircle:       { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginTop: 60, elevation: 4 },
  iconText:         { fontSize: 44 },
  successCircle:    { width: 120, height: 120, borderRadius: 60, backgroundColor: Colors.success, alignItems: 'center', justifyContent: 'center', marginTop: 50, elevation: 6 },
  checkIcon:        { fontSize: 60, color: Colors.surface, fontWeight: '800' },
  bigTitle:         { fontSize: 24, fontWeight: '800', color: Colors.textPrimary, marginTop: 20, textAlign: 'center' },
  subtitle:         { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 32, lineHeight: 22 },
  detailCard:       { backgroundColor: Colors.surface, borderRadius: 14, padding: 16, width: '90%', marginTop: 16, elevation: 2 },
  detailRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  detailLabel:      { fontSize: 13, color: Colors.textSecondary, fontWeight: '600' },
  detailValue:      { fontSize: 14, color: Colors.textPrimary, fontWeight: '700', maxWidth: 180, textAlign: 'right' },
  divider:          { height: 1, backgroundColor: Colors.border },
  infoCard:         { backgroundColor: Colors.surface, borderRadius: 12, padding: 16, width: '90%', marginTop: 16, elevation: 1 },
  infoLabel:        { fontSize: 12, color: Colors.textSecondary },
  infoValue:        { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, marginTop: 4 },
  primaryBtn:       { marginTop: 24, backgroundColor: Colors.success, borderRadius: 12, padding: 16, width: '90%', alignItems: 'center' },
  primaryBtnText:   { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  sendingDots:      { marginTop: 20 },
  sendingLog:       { fontSize: 14, color: Colors.success, fontWeight: '600' },
});
