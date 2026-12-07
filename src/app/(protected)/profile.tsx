import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { ProgressBar } from '@ui/ProgressBar';
import { ScreenHeader } from '@ui/ScreenHeader';
import { ListSkeleton } from '@ui/Skeleton';
import { RADII, SPACING, useTheme } from '@theme/tokens';

export default function ProfileScreen() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.getProfile(),
  });

  const profile = profileQuery.data?.profile;

  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhone(profile.phone || '');
      setDateOfBirth(profile.dateOfBirth || '');
      setAddress(profile.address || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  const handlePickAndUploadAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast({ type: 'error', title: 'Permission needed', message: 'Allow photo library access to update your picture.' });
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (picked.canceled || !picked.assets?.[0]?.uri) return;

    setUploadingAvatar(true);
    setUploadPct(25);
    try {
      const manipulated = await manipulateAsync(
        picked.assets[0].uri,
        [{ resize: { width: 512, height: 512 } }],
        { compress: 0.72, format: SaveFormat.JPEG },
      );
      setUploadPct(65);
      await api.uploadAvatar(manipulated.uri);
      setUploadPct(100);
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      showToast({ type: 'success', title: 'Profile photo updated' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Upload failed',
        message: err instanceof Error ? err.message : 'Could not upload photo',
      });
    } finally {
      setUploadingAvatar(false);
      setUploadPct(0);
    }
  };

  const handleSave = async () => {
    if (!firstName.trim()) {
      showToast({ type: 'error', title: 'First name is required' });
      return;
    }
    setSaving(true);
    try {
      await api.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth.trim(),
        address: address.trim(),
        bio: bio.trim(),
      });
      await refreshUser();
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      showToast({ type: 'success', title: 'Profile saved' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save failed',
        message: err instanceof Error ? err.message : 'Could not update profile',
      });
    } finally {
      setSaving(false);
    }
  };

  const avatarUri = api.resolveAssetUrl(profile?.avatarUrl);
  const initials = (firstName?.[0] || profile?.firstName?.[0] || 'E').toUpperCase();

  return (
    <ScreenContainer keyboardAware maxWidth={860}>
      <ScreenHeader title="Profile" subtitle="Personal information and photo" />

      {profileQuery.isLoading ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          <EditorialCard style={styles.avatarCard}>
            <View style={styles.avatarRow}>
              <Pressable onPress={handlePickAndUploadAvatar} style={styles.avatarWrap}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
                ) : (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: theme.sageSoft }]}>
                    <Text style={[styles.avatarText, { color: theme.sage }]}>{initials}</Text>
                  </View>
                )}
                <View style={[styles.cameraBadge, { backgroundColor: theme.sage, borderColor: theme.card }]}>
                  <Ionicons name="camera" size={14} color="#FFFFFF" />
                </View>
              </Pressable>

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.emailText, { color: theme.text }]} numberOfLines={1}>
                  {profile?.email}
                </Text>
                <View style={styles.badgeRow}>
                  <StatusBadge label={profile?.role || 'member'} tone="sage" />
                  <StatusBadge label="Email Locked" tone="neutral" />
                </View>
              </View>
            </View>

            {uploadingAvatar ? (
              <ProgressBar progress={uploadPct} label="Compressing & uploading photo…" />
            ) : (
              <NativeActionButton
                title="Change & Crop Photo"
                variant="secondary"
                onPress={handlePickAndUploadAvatar}
              />
            )}
          </EditorialCard>

          <EditorialCard style={styles.formCard}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <AppInput label="First Name" value={firstName} onChangeText={setFirstName} />
              </View>
              <View style={{ flex: 1 }}>
                <AppInput label="Last Name" value={lastName} onChangeText={setLastName} />
              </View>
            </View>

            <AppInput
              label="Mobile Number"
              placeholder="+91 98765 43210"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />

            <AppInput
              label="Date of Birth"
              placeholder="YYYY-MM-DD"
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
            />

            <AppInput
              label="Address"
              placeholder="Street, City, State"
              multiline
              value={address}
              onChangeText={setAddress}
            />

            <AppInput
              label="Bio"
              placeholder="Short introduction (optional)"
              multiline
              value={bio}
              onChangeText={setBio}
            />

            <NativeActionButton
              title={saving ? 'Saving…' : 'Save Profile'}
              loading={saving}
              onPress={handleSave}
            />
          </EditorialCard>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  avatarCard: {
    gap: SPACING.md,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarImg: {
    width: 72,
    height: 72,
    borderRadius: RADII.pill,
  },
  avatarPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '700',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailText: {
    fontSize: 14,
    fontWeight: '600',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    flexWrap: 'wrap',
  },
  formCard: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
