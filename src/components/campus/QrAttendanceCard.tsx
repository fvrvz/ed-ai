import React, { useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppInput, EditorialCard, StatusBadge } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export function QrAttendanceCard({ isStaff }: { isStaff: boolean }) {
  const theme = useTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = useCameraPermissions();

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);

  const coursesQuery = useQuery({
    queryKey: ['courses'],
    queryFn: () => api.listCourses(),
    enabled: isStaff,
  });

  const handleGenerate = async () => {
    const courseId = selectedCourseId || coursesQuery.data?.courses?.[0]?.id;
    if (!courseId) {
      showToast({ type: 'error', title: 'Select a course first' });
      return;
    }
    setBusy(true);
    try {
      const res = await api.createAttendanceQr(courseId);
      setActiveCode(res.code);
      setExpiresAt(res.expiresAt);
      showToast({ type: 'success', title: 'Check-in code generated' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed',
        message: err instanceof Error ? err.message : 'Could not create session code',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCheckIn = async (codeValue: string) => {
    const clean = codeValue.trim().toUpperCase();
    if (!clean) {
      showToast({ type: 'error', title: 'Enter or scan a session code' });
      return;
    }
    setBusy(true);
    try {
      await api.checkInAttendance(clean);
      setManualCode('');
      setScanning(false);
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
      showToast({ type: 'success', title: 'Checked in present!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Check-in failed',
        message: err instanceof Error ? err.message : 'Invalid or expired code',
      });
    } finally {
      setBusy(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        showToast({ type: 'error', title: 'Camera permission required to scan QR codes' });
        return;
      }
    }
    setScanning(true);
  };

  if (isStaff) {
    const courses = coursesQuery.data?.courses || [];
    const currentId = selectedCourseId || courses[0]?.id || '';
    return (
      <EditorialCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Ionicons name="qr-code-outline" size={18} color={theme.sage} />
            <Text style={[styles.title, { color: theme.text }]}>Class Check-In Code</Text>
          </View>
          <StatusBadge label="10-Min Session" tone="sage" />
        </View>

        {courses.length > 0 ? (
          <View style={styles.chipWrap}>
            {courses.map((c) => {
              const active = currentId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelectedCourseId(c.id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? theme.sage : theme.border,
                      backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? theme.sage : theme.text }]} numberOfLines={1}>
                    {c.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {activeCode ? (
          <View style={[styles.codeBox, { backgroundColor: theme.bgElevated }]}>
            <Text style={[styles.codeText, { color: theme.sage, fontFamily: TYPOGRAPHY.mono }]}>
              {activeCode}
            </Text>
            <Text style={[styles.codeSub, { color: theme.textMuted }]}>
              Expires {expiresAt ? new Date(expiresAt).toLocaleTimeString() : 'in 10 min'}
            </Text>
            <NativeActionButton
              title="Share Code with Class"
              variant="secondary"
              onPress={() => Share.share({ message: `EdAI Attendance Check-In Code: ${activeCode}` })}
            />
          </View>
        ) : null}

        <NativeActionButton
          title={busy ? 'Generating…' : 'Generate Session Code'}
          loading={busy}
          onPress={handleGenerate}
        />
      </EditorialCard>
    );
  }

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="scan-outline" size={18} color={theme.sage} />
        <Text style={[styles.title, { color: theme.text }]}>1-Tap Attendance Check-In</Text>
      </View>

      <AppInput
        placeholder="Enter class code (e.g. EDAI-7K9P2A)"
        autoCapitalize="characters"
        value={manualCode}
        onChangeText={setManualCode}
      />

      <View style={styles.btnRow}>
        <View style={{ flex: 1 }}>
          <NativeActionButton title="Scan QR" variant="secondary" onPress={openScanner} />
        </View>
        <View style={{ flex: 1 }}>
          <NativeActionButton
            title={busy ? 'Checking in…' : 'Check In'}
            loading={busy}
            onPress={() => handleCheckIn(manualCode)}
          />
        </View>
      </View>

      <Modal visible={scanning} animationType="slide" onRequestClose={() => setScanning(false)}>
        <View style={styles.scannerWrap}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (!busy && data) handleCheckIn(data);
            }}
          />
          <View style={styles.scannerFooter}>
            <NativeActionButton title="Cancel" variant="secondary" onPress={() => setScanning(false)} />
          </View>
        </View>
      </Modal>
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    maxWidth: '48%',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  codeBox: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  codeText: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  codeSub: {
    fontSize: 11,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  scannerWrap: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'flex-end',
  },
  scannerFooter: {
    padding: SPACING.xl,
  },
});
