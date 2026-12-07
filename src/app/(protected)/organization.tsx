import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '@contexts/ToastContext';
import { api, type OrgUnitItem } from '@lib/api-client';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { NativeActionButton, NativeSwitch } from '@ui/NativeControls';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ListSkeleton } from '@ui/Skeleton';
import { RADII, SPACING, useTheme } from '@theme/tokens';

const UNIT_TYPES = ['department', 'class', 'batch'] as const;

const DELEGATED_PERMISSIONS: ReadonlyArray<{ key: string; label: string; subtitle: string }> = [
  { key: 'onboard_edit_students', label: 'Onboard & Edit Students', subtitle: 'Add or update student details in unit' },
  { key: 'manage_student_status', label: 'Activate / Disable Students', subtitle: 'Control student access or remove' },
  { key: 'review_leaves', label: 'Approve / Reject Leaves', subtitle: 'Review student leave applications' },
  { key: 'manage_courses', label: 'Manage Courses & Materials', subtitle: 'Create courses & upload notes' },
  { key: 'view_audit_logs', label: 'View Audit History', subtitle: 'Inspect critical action logs' },
];

export default function OrganizationScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState<(typeof UNIT_TYPES)[number]>('class');
  const [creating, setCreating] = useState(false);

  const [editingUnit, setEditingUnit] = useState<OrgUnitItem | null>(null);
  const [headUserId, setHeadUserId] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [savingUnit, setSavingUnit] = useState(false);

  const orgQuery = useQuery({
    queryKey: ['org-units'],
    queryFn: () => api.listOrgUnits(),
  });

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api.listUsers(),
  });

  const users = usersQuery.data?.users || [];
  const staff = users.filter((u) => u.role === 'teacher' || u.role === 'admin');
  const students = users.filter((u) => u.role === 'student' || u.role === 'parent');

  const handleCreateUnit = async () => {
    if (!name.trim()) {
      showToast({ type: 'error', title: 'Unit name is required' });
      return;
    }
    setCreating(true);
    try {
      await api.createOrgUnit({ name: name.trim(), unitType });
      setName('');
      queryClient.invalidateQueries({ queryKey: ['org-units'] });
      queryClient.invalidateQueries({ queryKey: ['institution-analytics'] });
      showToast({ type: 'success', title: 'Unit created' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Create failed',
        message: err instanceof Error ? err.message : 'Could not create unit',
      });
    } finally {
      setCreating(false);
    }
  };

  const openEditor = (unit: OrgUnitItem) => {
    setEditingUnit(unit);
    setHeadUserId(unit.head_user_id);
    setPermissions(unit.permissions || []);
    setMemberIds(unit.memberIds || []);
  };

  const togglePermission = (key: string) => {
    setPermissions((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleMember = (id: string) => {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
  };

  const handleSaveUnit = async () => {
    if (!editingUnit) return;
    setSavingUnit(true);
    try {
      await api.updateOrgUnit(editingUnit.id, {
        headUserId,
        permissions,
        memberIds,
      });
      setEditingUnit(null);
      queryClient.invalidateQueries({ queryKey: ['org-units'] });
      queryClient.invalidateQueries({ queryKey: ['institution-analytics'] });
      showToast({ type: 'success', title: 'Head & permissions updated' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Could not save unit',
      });
    } finally {
      setSavingUnit(false);
    }
  };

  return (
    <ScreenContainer keyboardAware maxWidth={1020}>
      <ScreenHeader
        title="Organization & Heads"
        subtitle="Structure classes, departments, and delegated permissions"
      />

      <EditorialCard style={styles.card}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>Create Unit</Text>
        <View style={styles.chipRow}>
          {UNIT_TYPES.map((t) => {
            const active = unitType === t;
            return (
              <Pressable
                key={t}
                onPress={() => setUnitType(t)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? theme.sage : theme.borderStrong,
                    backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? theme.sage : theme.text }]}>
                  {t.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <AppInput placeholder="e.g. Grade 12 · Section A" value={name} onChangeText={setName} />
        <NativeActionButton
          title={creating ? 'Creating…' : 'Add Unit'}
          loading={creating}
          onPress={handleCreateUnit}
        />
      </EditorialCard>

      {editingUnit ? (
        <EditorialCard style={[styles.card, { borderColor: theme.sage, borderWidth: 1.5 }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              Configure: {editingUnit.name}
            </Text>
            <Pressable onPress={() => setEditingUnit(null)} hitSlop={8}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </Pressable>
          </View>

          <Text style={[styles.subLabel, { color: theme.textMuted }]}>Assign Unit Head / Lead</Text>
          <View style={styles.wrapRow}>
            <Pressable
              onPress={() => setHeadUserId(null)}
              style={[
                styles.pickChip,
                {
                  borderColor: headUserId === null ? theme.sage : theme.border,
                  backgroundColor: headUserId === null ? theme.sageSoft : theme.bgElevated,
                },
              ]}
            >
              <Text style={[styles.pickText, { color: headUserId === null ? theme.sage : theme.text }]}>
                Unassigned
              </Text>
            </Pressable>
            {staff.map((s) => {
              const active = headUserId === s.id;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => setHeadUserId(s.id)}
                  style={[
                    styles.pickChip,
                    {
                      borderColor: active ? theme.sage : theme.border,
                      backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                    },
                  ]}
                >
                  <Text style={[styles.pickText, { color: active ? theme.sage : theme.text }]}>
                    {s.first_name} {s.last_name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.subLabel, { color: theme.textMuted }]}>Delegated Head Permissions</Text>
          {DELEGATED_PERMISSIONS.map((p) => (
            <NativeSwitch
              key={p.key}
              label={p.label}
              subtitle={p.subtitle}
              value={permissions.includes(p.key)}
              onValueChange={() => togglePermission(p.key)}
            />
          ))}

          {students.length > 0 ? (
            <>
              <Text style={[styles.subLabel, { color: theme.textMuted }]}>
                Assigned Students ({memberIds.length})
              </Text>
              <View style={styles.wrapRow}>
                {students.map((st) => {
                  const active = memberIds.includes(st.id);
                  return (
                    <Pressable
                      key={st.id}
                      onPress={() => toggleMember(st.id)}
                      style={[
                        styles.pickChip,
                        {
                          borderColor: active ? theme.terracotta : theme.border,
                          backgroundColor: active ? theme.terracottaSoft : theme.bgElevated,
                        },
                      ]}
                    >
                      <Text style={[styles.pickText, { color: active ? theme.terracotta : theme.text }]}>
                        {st.first_name} {st.last_name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <NativeActionButton
            title={savingUnit ? 'Saving…' : 'Save Head & Permissions'}
            loading={savingUnit}
            onPress={handleSaveUnit}
          />
        </EditorialCard>
      ) : null}

      {orgQuery.isLoading ? (
        <ListSkeleton rows={3} />
      ) : (
        (orgQuery.data?.units || []).map((unit) => (
          <EditorialCard key={unit.id} style={styles.card} onPress={() => openEditor(unit)}>
            <View style={styles.rowBetween}>
              <Text style={[styles.unitName, { color: theme.text }]}>{unit.name}</Text>
              <StatusBadge label={unit.unit_type} tone="sage" />
            </View>
            <Text style={[styles.unitMeta, { color: theme.textMuted }]}>
              Head: {unit.head_name || 'Unassigned'} · {unit.member_count} students ·{' '}
              {unit.permissions.length} permissions
            </Text>
          </EditorialCard>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chip: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  pickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  pickText: {
    fontSize: 12,
    fontWeight: '600',
  },
  unitName: {
    fontSize: 15,
    fontWeight: '700',
  },
  unitMeta: {
    fontSize: 12,
  },
});
