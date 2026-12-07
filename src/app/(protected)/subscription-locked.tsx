import React, { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@contexts/AuthContext';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import { AppInput, EditorialCard, ScreenContainer, StatusBadge } from '@ui/Primitives';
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
  const [selectedPlan, setSelectedPlan] = useState<'starter_yearly' | 'campus_yearly' | 'enterprise_yearly'>('campus_yearly');
  const [upiIntent, setUpiIntent] = useState<{
    referenceId: string;
    upiId: string;
    amountInr: number;
    amountUsd: number;
    upiUri: string;
  } | null>(null);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);

  const daysLeft = institutionSubscription?.daysUntilDeletion ?? 60;
  const scheduledDate = institutionSubscription?.deletionScheduledAt
    ? new Date(institutionSubscription.deletionScheduledAt).toLocaleDateString()
    : 'within 60 days';

  const handlePayPalCheckout = async () => {
    setRequesting(true);
    try {
      const order = await api.createPayPalOrder(selectedPlan);
      await WebBrowser.openBrowserAsync(order.approveUrl);
      await refreshUser();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'PayPal unavailable',
        message: err instanceof Error ? err.message : 'Try UPI or contact support',
      });
    } finally {
      setRequesting(false);
    }
  };

  const handleUpiIntent = async () => {
    setRequesting(true);
    try {
      const intent = await api.createUpiIntent(selectedPlan);
      setUpiIntent(intent);
      await Linking.openURL(intent.upiUri).catch(() => {});
    } catch (err) {
      showToast({
        type: 'error',
        title: 'UPI unavailable',
        message: err instanceof Error ? err.message : 'Could not initialize UPI payment',
      });
    } finally {
      setRequesting(false);
    }
  };

  const handleSubmitUtr = async () => {
    if (!upiIntent || utr.trim().length < 8) {
      showToast({ type: 'error', title: 'Invalid UTR', message: 'Enter a valid 8+ character UPI UTR/Reference.' });
      return;
    }
    setSubmittingUtr(true);
    try {
      const res = await api.submitUpiUtr({
        referenceId: upiIntent.referenceId,
        utrNumber: utr.trim(),
        plan: selectedPlan,
        amountUsd: upiIntent.amountUsd,
      });
      setUtr('');
      setUpiIntent(null);
      showToast({ type: 'success', title: 'UTR submitted', message: res.message });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Submission failed',
        message: err instanceof Error ? err.message : 'Unable to submit UTR',
      });
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handlePurchaseSubscription = async () => {
    setRequesting(true);
    try {
      const res = await api.requestInstitutionSubscription({ plan: selectedPlan });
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
    <ScreenContainer maxWidth={680}>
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
            <Text style={[styles.cardTitle, { color: theme.text }]}>Renew &amp; Pay Subscription</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs }}>
              {(
                [
                  { id: 'starter_yearly', label: 'Starter ($199/yr)' },
                  { id: 'campus_yearly', label: 'Campus ($499/yr)' },
                  { id: 'enterprise_yearly', label: 'Enterprise ($1,299/yr)' },
                ] as const
              ).map((p) => {
                const active = selectedPlan === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setSelectedPlan(p.id);
                      setUpiIntent(null);
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: RADII.md,
                      borderWidth: 1,
                      borderColor: active ? theme.sage : theme.border,
                      backgroundColor: active ? theme.sageSoft : theme.bgElevated,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? theme.sage : theme.text }}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <NativeActionButton
              title={requesting ? 'Opening Checkout…' : 'Pay with PayPal (Instant Activation)'}
              loading={requesting}
              onPress={handlePayPalCheckout}
            />
            <NativeActionButton
              title="Pay via Direct UPI (0% Fee)"
              variant="secondary"
              disabled={requesting}
              onPress={handleUpiIntent}
            />

            {upiIntent ? (
              <View style={{ padding: SPACING.md, borderRadius: RADII.md, backgroundColor: theme.bgElevated, gap: SPACING.sm }}>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.text }}>
                  Pay ₹{upiIntent.amountInr} (${upiIntent.amountUsd}) to {upiIntent.upiId}
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                  Ref: {upiIntent.referenceId}. After paying in your UPI app, enter the 12-digit UTR below:
                </Text>
                <AppInput placeholder="Enter UPI UTR / Transaction ID" value={utr} onChangeText={setUtr} />
                <NativeActionButton
                  title={submittingUtr ? 'Submitting UTR…' : 'Submit UTR for Verification'}
                  loading={submittingUtr}
                  onPress={handleSubmitUtr}
                />
              </View>
            ) : null}

            <NativeActionButton
              title="Request Manual Invoice"
              variant="secondary"
              disabled={requesting}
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
