import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@contexts/ToastContext';
import { api, type UserRole } from '@lib/api-client';
import { EditorialCard } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, useTheme } from '@theme/tokens';

interface UserSummary {
  id: string;
  first_name: string;
  last_name: string;
  role: UserRole;
}

export function ParentLinkCard({ users }: { users: UserSummary[] }) {
  const theme = useTheme();
  const { showToast } = useToast();
  const parents = users.filter((u) => u.role === 'parent');
  const students = users.filter((u) => u.role === 'student');

  const [parentId, setParentId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [busy, setBusy] = useState(false);

  if (parents.length === 0 || students.length === 0) return null;

  const activeParent = parentId || parents[0].id;
  const activeStudent = studentId || students[0].id;

  const handleLink = async () => {
    setBusy(true);
    try {
      await api.linkParentStudent(activeParent, activeStudent);
      showToast({ type: 'success', title: 'Guardian linked to student' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Link failed',
        message: err instanceof Error ? err.message : 'Could not link guardian',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorialCard style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="link-outline" size={18} color={theme.sage} />
        <Text style={[styles.title, { color: theme.text }]}>Link Parent &amp; Student</Text>
      </View>

      <Text style={[styles.label, { color: theme.textMuted }]}>Parent</Text>
      <View style={styles.wrap}>
        {parents.map((p) => {
          const active = activeParent === p.id;
          return (
            <Pressable
              key={p.id}
              onPress={() => setParentId(p.id)}
              style={[
                styles.chip,
                {
                  borderColor: active ? theme.sage : theme.border,
                  backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? theme.sage : theme.text }]}>
                {p.first_name} {p.last_name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: theme.textMuted }]}>Student</Text>
      <View style={styles.wrap}>
        {students.map((s) => {
          const active = activeStudent === s.id;
          return (
            <Pressable
              key={s.id}
              onPress={() => setStudentId(s.id)}
              style={[
                styles.chip,
                {
                  borderColor: active ? theme.terracotta : theme.border,
                  backgroundColor: active ? theme.terracottaSoft : theme.bgElevated,
                },
              ]}
            >
              <Text style={[styles.chipText, { color: active ? theme.terracotta : theme.text }]}>
                {s.first_name} {s.last_name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <NativeActionButton title={busy ? 'Linking…' : 'Link Guardian'} loading={busy} onPress={handleLink} />
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  title: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
});
