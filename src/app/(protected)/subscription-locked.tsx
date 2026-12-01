import React, { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
import { FadeInView } from '@ui/Motion';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export default function SubscriptionLockedScreen() {
  const theme = useTheme();
  const { institutionSubscription, isAdmin, refreshUser, logout } = useAuth();
  const { showToast } = useToast();

  const [downloading, setDownloading] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [checking, setChecking] = useState(false);

  const daysLeft = institutionSubscription?.daysUntilDeletion ?? 60;
  const scheduledDate = institutionSubscription?.deletionScheduledAt
    ? new Date(institutionSubscription.deletionScheduledAt).toLocaleDateString()
    : 'within 60 days';

  const handlePurchaseSubscription = async () => {
    setRequesting(true);
    try {
      const res = await api.requestInstitutionSubscription({ plan: 'campus_yearly' });
      showToast({ type: 'success', title: 'Subscription request sent', message: res.message });
      await WebBrowser.openBrowserAsync('https://edai.byfaraaz.com/#pricing');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not open subscription page',
        message: err instanceof Error ? err.message : 'Try again shortly',
      });
    } finally {
      setRequesting(false);
    }
  };

  const handleDownloadData = async () => {
    setDownloading(true);
    try {
      const data = await api.exportInstitutionData();
      const json = JSON.stringify(data, null, 2);
      await Share.share({
        title: `${institutionSubscription?.institutionCode || 'EdAI'}-data-export.json`,
        message: json,
      });
      showToast({ type: 'success', title: 'Institution data exported' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Export failed',
        message: err instanceof Error ? err.message : 'Unable to export institution data',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      await refreshUser();
      showToast({ type: 'info', title: 'Status refreshed' });
    } catch {
      showToast({ type: 'error', title: 'Could not refresh status' });
    } finally {
      setChecking(false);
    }
  };

  return (
    <ScreenContainer>
      <FadeInView delay={40}>
        <View style={[styles.heroCard, { backgroundColor: theme.mode === 'dark' ? '#1E2433' : '#0F172A' }]}>
          <View style={styles.heroPill}>
            <Ionicons name="lock-closed-outline" size={13} color="#FCA5A5" />
            <Text style={styles.heroPillText}>Subscription Required</Text>
          </View>
          <Text style={styles.heroTitle}>
            {institutionSubscription?.institutionName || 'Institution'} is Disabled
          </Text>
          <Text style={styles.heroSub}>
            Please purchase an active yearly subscription to reactivate your campus workspace.
          </Text>
        </View>
      </FadeInView>

      <FadeInView delay={90}>
        <EditorialCard style={styles.card}>
          <View style={styles.rowBetween}>
            <StatusBadge label="Retention Window" tone="amber" />
            <Text style={[styles.monoText, { color: theme.textMuted }]}>
              {daysLeft} days left
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            2-Month Inactivity Deletion Policy
          </Text>
          <Text style={[styles.bodyText, { color: theme.textMuted }]}>
            If your institution is not reactivated within 2 months of continuous inactivity (by {scheduledDate}), all courses, members, and records will be permanently deleted.
          </Text>
          <Text style={[styles.bodyText, { color: theme.textMuted }]}>
            You can download a complete copy of your institution&apos;s data anytime during this window. In the final 3 days before deletion, EdAI will also automatically email your data backup to your institution administrators.
          </Text>
        </EditorialCard>
      </FadeInView>

      {isAdmin ? (
        <FadeInView delay={140}>
          <EditorialCard style={styles.card}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Administrator Actions</Text>
            <NativeActionButton
              title={requesting ? 'Opening Plans…' : 'Purchase Yearly Subscription'}
              loading={requesting}
              onPress={handlePurchaseSubscription}
            />
            <NativeActionButton
              title={downloading ? 'Preparing Export…' : 'Download Institution Data'}
              variant="secondary"
              loading={downloading}
              onPress={handleDownloadData}
            />
            <NativeActionButton
              title={checking ? 'Checking…' : 'Check Subscription Status'}
              variant="secondary"
              loading={checking}
              onPress={handleCheckStatus}
            />
          </EditorialCard>
        </FadeInView>
      ) : (
        <FadeInView delay={140}>
          <EditorialCard style={styles.card}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Contact Your Administrator</Text>
            <Text style={[styles.bodyText, { color: theme.textMuted }]}>
              Your institution administrator needs to purchase a yearly subscription to restore access for teachers, students, and parents.
            </Text>
            <NativeActionButton
              title={checking ? 'Checking…' : 'Check Subscription Status'}
              variant="secondary"
              loading={checking}
              onPress={handleCheckStatus}
            />
          </EditorialCard>
        </FadeInView>
      )}

      <NativeActionButton title="Sign Out" variant="secondary" onPress={logout} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heroCard: { borderRadius: RADII.xl, padding: SPACING.xl, gap: SPACING.xs },
  heroPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  heroPillText: { color: '#FCA5A5', fontSize: 11, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', marginTop: 4 },
  heroSub: { color: '#CBD5E1', fontSize: 13, lineHeight: 19 },
  card: { gap: SPACING.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monoText: { fontSize: 12, fontFamily: TYPOGRAPHY.mono, fontWeight: '600' },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  bodyText: { fontSize: 13, lineHeight: 19 },
});
