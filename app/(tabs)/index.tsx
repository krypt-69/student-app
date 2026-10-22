import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, Animated, Easing, TextInput, Modal,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { State } from 'react-native-ble-plx';
import { Colors } from '../../constants/colors';
import { checkBluetoothState, onBluetoothStateChange, startScanning, stopScanning } from '../../services/ble';
import { initDatabase, getProfile, saveProfile, hasAttendedSession } from '../../services/storage';
import { generateStudentId } from '../../utils/studentId';
import { DetectedSession } from '../../types';

export default function ScanScreen() {
  const [scanning, setScanning]         = useState(false);
  const [bleReady, setBleReady]         = useState(false);
  const [shortId, setShortId]           = useState<string | null>(null);
  const [admissionNumber, setAdmission] = useState<string | null>(null);
  const [detected, setDetected]         = useState<DetectedSession | null>(null);
  const [statusText, setStatusText]     = useState('Initializing...');
  const [modalVisible, setModal]        = useState(false);
  const [showIdModal, setShowIdModal]   = useState(false);
  const [inputAdm, setInputAdm]         = useState('');

  const pulseAnim   = useRef(new Animated.Value(1)).current;
  const pulseLoop   = useRef<Animated.CompositeAnimation | null>(null);
  const seenRef     = useRef<Set<string>>(new Set());
  const scanningRef = useRef(false);

  useEffect(() => {
    initDatabase();
    const profile = getProfile();
    if (profile) {
      setShortId(profile.shortId);
      setAdmission(profile.admissionNumber);
    }
    const sub = onBluetoothStateChange((state) => {
      if (state === State.PoweredOn) {
        setBleReady(true);
        setStatusText(profile ? 'Ready to scan' : 'Set your admission number first');
      } else {
        setBleReady(false);
        setStatusText('Bluetooth is off — please enable it');
      }
    });
    return () => { sub.remove(); stopScanning(); };
  }, []);

  const startPulse = () => {
    pulseLoop.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.4, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    pulseLoop.current.start();
  };

  const stopPulse = () => {
    pulseLoop.current?.stop();
    pulseAnim.setValue(1);
  };

  const handleSaveAdmission = () => {
    if (!inputAdm.trim()) {
      Alert.alert('Error', 'Please enter your admission number.');
      return;
    }
    const adm = inputAdm.trim().toUpperCase();
    const generated = generateStudentId(adm);
    saveProfile(adm);
    setShortId(generated);
    setAdmission(adm);
    setStatusText('Ready to scan');
    setModal(false);
  };

  const handleStartScan = async () => {
    if (!shortId) {
      setModal(true);
      return;
    }
    const state = await checkBluetoothState();
    if (state !== State.PoweredOn) {
      Alert.alert('Bluetooth Off', 'Please turn on Bluetooth to scan.');
      return;
    }
    scanningRef.current = true;
    setScanning(true);
    setDetected(null);
    setStatusText('Scanning for lecture sessions nearby...');
    seenRef.current.clear();
    startPulse();

    startScanning(
      (session) => {
        if (seenRef.current.has(session.sessionId)) return;
        seenRef.current.add(session.sessionId);
        stopScan();
        handleSessionDetected(session);
      },
      (error) => {
        setStatusText(`Error: ${error.message}`);
        stopScan();
      }
    );

    setTimeout(() => {
      if (scanningRef.current) {
        stopScan();
        setStatusText('No session found nearby — try again');
      }
    }, 30000);
  };

  const stopScan = () => {
    scanningRef.current = false;
    stopScanning();
    setScanning(false);
    stopPulse();
  };

  const handleSessionDetected = (session: DetectedSession) => {
    if (!shortId) return;
    if (hasAttendedSession(session.sessionId, shortId)) {
      setStatusText('Already marked present for this session');
      setDetected(session);
      return;
    }
    setDetected(session);
    setStatusText('Session found!');
    router.push({
      pathname: '/attendance',
      params: {
        sessionId: session.sessionId,
        courseCode: session.courseCode,
        lecturerId: session.lecturerId,
        studentId: shortId,
      },
    });
  };

  return (
    <View style={styles.container}>

      {/* Admission Number Modal */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'android' ? 'height' : 'padding'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalIconBox}>
              <Text style={styles.modalIcon}>🎓</Text>
            </View>
            <Text style={styles.modalTitle}>Your Admission Number</Text>
            <Text style={styles.modalSub}>
              Enter your university admission number exactly as issued.
              This is stored only on your device.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. I132/G/13677/24"
              placeholderTextColor={Colors.textSecondary}
              value={inputAdm}
              onChangeText={setInputAdm}
              autoCapitalize="characters"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveAdmission}
            />
            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveAdmission}>
              <Text style={styles.saveBtnText}>Save & Continue</Text>
            </TouchableOpacity>
            {admissionNumber && (
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Show ID Modal */}
      <Modal visible={showIdModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.idModalCard}>
            <Text style={styles.idModalTitle}>Your BLE Identity</Text>
            <Text style={styles.idModalSub}>
              This short ID is transmitted over Bluetooth during attendance.
              Your full admission number never leaves your device.
            </Text>
            <View style={styles.idBox}>
              <Text style={styles.idBoxLabel}>Admission Number</Text>
              <Text style={styles.idBoxValue}>{admissionNumber}</Text>
            </View>
            <View style={styles.idBox}>
              <Text style={styles.idBoxLabel}>Generated Short ID</Text>
              <Text style={styles.idBoxId}>{shortId}</Text>
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={() => setShowIdModal(false)}>
              <Text style={styles.saveBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Profile Bar */}
      <View style={styles.profileBar}>
        <TouchableOpacity
          style={styles.profileInfo}
          onPress={() => { setInputAdm(admissionNumber ?? ''); setModal(true); }}
        >
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>
              {admissionNumber ? admissionNumber.charAt(0) : '?'}
            </Text>
          </View>
          <View>
            <Text style={styles.profileLabel}>
              {admissionNumber ? admissionNumber : 'Tap to set admission number'}
            </Text>
            {admissionNumber && (
              <Text style={styles.profileSub}>Tap to change</Text>
            )}
          </View>
        </TouchableOpacity>
        {admissionNumber && (
          <TouchableOpacity
            style={styles.idBtn}
            onPress={() => setShowIdModal(true)}
          >
            <Text style={styles.idBtnText}>View ID</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Main Scan Area */}
      <View style={styles.scanArea}>
        {/* Outer pulse rings */}
        <Animated.View style={[styles.pulseRing2, { transform: [{ scale: pulseAnim }], opacity: scanning ? 0.08 : 0 }]} />
        <Animated.View style={[styles.pulseRing1, { transform: [{ scale: pulseAnim }], opacity: scanning ? 0.15 : 0 }]} />

        <TouchableOpacity
          style={[
            styles.scanButton,
            { backgroundColor: scanning ? Colors.danger : Colors.success }
          ]}
          onPress={scanning ? stopScan : handleStartScan}
          activeOpacity={0.85}
        >
          <Text style={styles.scanIcon}>{scanning ? '⬛' : '📡'}</Text>
          <Text style={styles.scanLabel}>{scanning ? 'STOP' : 'SCAN'}</Text>
          <Text style={styles.scanSubLabel}>
            {scanning ? 'Tap to stop' : 'Tap to start'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Status */}
      <View style={styles.statusRow}>
        <View style={[
          styles.statusDot,
          { backgroundColor: scanning ? Colors.warning : bleReady ? Colors.success : Colors.danger }
        ]} />
        <Text style={styles.statusText}>{statusText}</Text>
      </View>

      {/* Detected Session Card */}
      {detected && (
        <View style={styles.detectedCard}>
          <Text style={styles.detectedLabel}>Last Session Detected</Text>
          <Text style={styles.detectedCourse}>{detected.courseCode}</Text>
          <Text style={styles.detectedMeta}>
            {new Date(detected.timestamp).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      )}

      {/* Instructions */}
      {!scanning && !detected && admissionNumber && (
        <View style={styles.instructions}>
          <View style={styles.instructionRow}>
            <Text style={styles.instructionNum}>1</Text>
            <Text style={styles.instructionText}>Make sure you are inside the classroom</Text>
          </View>
          <View style={styles.instructionRow}>
            <Text style={styles.instructionNum}>2</Text>
            <Text style={styles.instructionText}>Turn on Bluetooth and Location</Text>
          </View>
          <View style={styles.instructionRow}>
            <Text style={styles.instructionNum}>3</Text>
            <Text style={styles.instructionText}>Tap SCAN when the lecturer starts the session</Text>
          </View>
        </View>
      )}

      {/* No admission set */}
      {!admissionNumber && (
        <TouchableOpacity
          style={styles.setupCard}
          onPress={() => { setInputAdm(''); setModal(true); }}
        >
          <Text style={styles.setupTitle}>Set Up Your Profile</Text>
          <Text style={styles.setupText}>
            Tap here to enter your admission number and get started
          </Text>
          <Text style={styles.setupArrow}>Get Started →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.background },
  profileBar:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.surface, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  profileInfo:      { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  avatarCircle:     { width: 38, height: 38, borderRadius: 19, backgroundColor: Colors.success, alignItems: 'center', justifyContent: 'center' },
  avatarText:       { fontSize: 16, fontWeight: '800', color: Colors.surface },
  profileLabel:     { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  profileSub:       { fontSize: 11, color: Colors.textSecondary, marginTop: 1 },
  idBtn:            { backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.success, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  idBtnText:        { fontSize: 12, fontWeight: '700', color: Colors.success },
  scanArea:         { alignItems: 'center', justifyContent: 'center', marginTop: 50, height: 240 },
  pulseRing1:       { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: Colors.success },
  pulseRing2:       { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: Colors.success },
  scanButton:       { width: 170, height: 170, borderRadius: 85, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: Colors.success, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
  scanIcon:         { fontSize: 40 },
  scanLabel:        { fontSize: 20, fontWeight: '800', color: Colors.surface, marginTop: 4, letterSpacing: 4 },
  scanSubLabel:     { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  statusRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, paddingHorizontal: 32 },
  statusDot:        { width: 8, height: 8, borderRadius: 4 },
  statusText:       { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', flex: 1 },
  detectedCard:     { marginHorizontal: 24, marginTop: 24, backgroundColor: Colors.surface, borderRadius: 14, padding: 16, alignItems: 'center', borderLeftWidth: 4, borderLeftColor: Colors.success, elevation: 2 },
  detectedLabel:    { fontSize: 11, color: Colors.textSecondary, marginBottom: 4 },
  detectedCourse:   { fontSize: 24, fontWeight: '800', color: Colors.success },
  detectedMeta:     { fontSize: 13, color: Colors.textSecondary, marginTop: 4 },
  instructions:     { marginHorizontal: 24, marginTop: 28, gap: 14 },
  instructionRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  instructionNum:   { width: 24, height: 24, borderRadius: 12, backgroundColor: Colors.success, textAlign: 'center', lineHeight: 24, fontSize: 12, fontWeight: '800', color: Colors.surface },
  instructionText:  { fontSize: 14, color: Colors.textSecondary, flex: 1, lineHeight: 22 },
  setupCard:        { marginHorizontal: 24, marginTop: 32, backgroundColor: Colors.surface, borderRadius: 14, padding: 24, alignItems: 'center', borderWidth: 2, borderColor: Colors.success, borderStyle: 'dashed', elevation: 1 },
  setupTitle:       { fontSize: 18, fontWeight: '800', color: Colors.textPrimary, marginBottom: 8 },
  setupText:        { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  setupArrow:       { fontSize: 15, fontWeight: '700', color: Colors.success, marginTop: 14 },
  modalOverlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  modalCard:        { backgroundColor: Colors.surface, borderRadius: 20, padding: 28, width: '100%', gap: 14, alignItems: 'center' },
  modalIconBox:     { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.success + '20', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  modalIcon:        { fontSize: 32 },
  modalTitle:       { fontSize: 20, fontWeight: '800', color: Colors.textPrimary, textAlign: 'center' },
  modalSub:         { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  modalInput:       { width: '100%', borderWidth: 1.5, borderColor: Colors.success, borderRadius: 10, padding: 14, fontSize: 16, color: Colors.textPrimary, backgroundColor: Colors.background, textAlign: 'center', letterSpacing: 1 },
  saveBtn:          { width: '100%', backgroundColor: Colors.success, borderRadius: 10, padding: 15, alignItems: 'center' },
  saveBtnText:      { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  cancelBtn:        { padding: 10 },
  cancelBtnText:    { color: Colors.textSecondary, fontSize: 14 },
  idModalCard:      { backgroundColor: Colors.surface, borderRadius: 20, padding: 28, width: '100%', gap: 16 },
  idModalTitle:     { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  idModalSub:       { fontSize: 13, color: Colors.textSecondary, lineHeight: 20 },
  idBox:            { backgroundColor: Colors.background, borderRadius: 10, padding: 14, gap: 4 },
  idBoxLabel:       { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },
  idBoxValue:       { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  idBoxId:          { fontSize: 20, fontWeight: '800', color: Colors.success, fontFamily: 'monospace', letterSpacing: 4 },
});
