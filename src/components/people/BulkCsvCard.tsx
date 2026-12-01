import React, { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppInput, EditorialCard } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { SPACING, useTheme } from '@theme/tokens';

function parseCsvRows(raw: string): Array<{ firstName: string; lastName?: string; email: string; phone?: string }> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const startIdx = lines[0].toLowerCase().includes('email') ? 1 : 0;
  const rows: Array<{ firstName: string; lastName?: string; email: string; phone?: string }> = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length >= 3 && cols[2].includes('@')) {
      rows.push({ firstName: cols[0], lastName: cols[1], email: cols[2], phone: cols[3] });
    } else if (cols.length >= 2 && cols[1].includes('@')) {
      rows.push({ firstName: cols[0], email: cols[1], phone: cols[2] });
    }
  }
  return rows;
}

export function BulkCsvCard({ onDone }: { onDone: () => void }) {
  const theme = useTheme();
  const { showToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [busy, setBusy] = useState(false);

  const runBulkImport = async (raw: string) => {
    const parsed = parseCsvRows(raw);
    if (parsed.length === 0) {
      showToast({
        type: 'error',
        title: 'No valid rows found',
        message: 'Use format: firstName,lastName,email,phone',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await api.bulkCreateStudents(parsed);
      setCsvText('');
      onDone();
      showToast({
        type: 'success',
        title: `Imported ${res.created.length} students`,
        message: res.skipped.length > 0 ? `${res.skipped.length} skipped` : undefined,
      });

      if (res.created.length > 0) {
        const sheet = [
          'firstName,lastName,email,temporaryPassword',
          ...res.created.map((c) => `${c.firstName},${c.lastName},${c.email},${c.temporaryPassword}`),
        ].join('\n');
        await Share.share({ message: sheet, title: 'EdAI Student Credentials Sheet' });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Import failed',
        message: err instanceof Error ? err.message : 'Unable to import roster',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePickCsv = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const text = await new File(res.assets[0].uri).text();
    setCsvText(text);
    await runBulkImport(text);
  };

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="document-attach-outline" size={18} color={theme.sage} />
        <Text style={[styles.title, { color: theme.text }]}>Bulk CSV Student Import</Text>
      </View>
      <Text style={[styles.sub, { color: theme.textMuted }]}>
        Format: firstName,lastName,email,phone (exports a shareable credentials sheet).
      </Text>
      <NativeActionButton title="Pick CSV File" variant="secondary" disabled={busy} onPress={handlePickCsv} />
      <AppInput
        placeholder={'Aarav,Sharma,aarav@school.edu,+919876543210'}
        multiline
        value={csvText}
        onChangeText={setCsvText}
        style={{ minHeight: 76, textAlignVertical: 'top' }}
      />
      {csvText.trim() ? (
        <NativeActionButton
          title={busy ? 'Importing…' : 'Import & Export Credentials'}
          loading={busy}
          onPress={() => runBulkImport(csvText)}
        />
      ) : null}
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12, lineHeight: 17 },
});
