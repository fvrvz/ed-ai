import React, { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, UserRole } from "../../../lib/api-client";
import {
  AppButton,
  AppInput,
  EditorialCard,
  ScreenContainer,
  SectionHeading,
  StatusBadge,
} from "../../../components/ui/Primitives";
import { NativeSwitch } from "../../../components/ui/NativeControls";
import { ThemeSelectorCard } from "../../../components/ui/ThemeSelectorCard";
import { SPACING, useTheme } from "../../../theme/tokens";

export default function AdminSettingsScreen() {
  const theme = useTheme();
  const queryClient = useQueryClient();

  const [groqKey, setGroqKey] = useState("");
  const [modelName, setModelName] = useState("llama-3.3-70b-versatile");
  const [socraticDefault, setSocraticDefault] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("student");
  const [addingUser, setAddingUser] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.getSettings(),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => api.listUsers(),
  });

  const handleSaveAi = async () => {
    setSavingAi(true);
    try {
      await api.updateSettings({
        groqApiKey: groqKey.trim() || undefined,
        groqModelName: modelName.trim(),
        socraticDefault,
      });
      setGroqKey("");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      Alert.alert("Saved", "Server-side AI configuration updated.");
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to save settings",
      );
    } finally {
      setSavingAi(false);
    }
  };

  const handleOnboardUser = async () => {
    if (!newEmail.trim() || !newFirst.trim()) return;
    setAddingUser(true);
    try {
      await api.createUser({
        email: newEmail.trim(),
        password: "Edai@2026",
        firstName: newFirst.trim(),
        lastName: newLast.trim(),
        role: newRole,
      });
      setNewEmail("");
      setNewFirst("");
      setNewLast("");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      Alert.alert(
        "Onboarded",
        "User created with default temporary password Edai@2026.",
      );
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to onboard user",
      );
    } finally {
      setAddingUser(false);
    }
  };

  return (
    <ScreenContainer keyboardAware>
      <SectionHeading
        title="Settings & Access"
        subtitle="Appearance, server-side LLM vault, and institutional onboarding."
      />

      <ThemeSelectorCard />

      <EditorialCard style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>
            Server-Side LLM Vault
          </Text>
          <StatusBadge
            label={
              settingsQuery.data?.hasGroqKey
                ? `Key: ${settingsQuery.data.groqKeyMasked}`
                : "Using Platform Key"
            }
            tone="sage"
          />
        </View>
        <AppInput
          label="Groq API Key (Optional override)"
          placeholder="gsk_..."
          secureTextEntry
          value={groqKey}
          onChangeText={setGroqKey}
        />
        <AppInput label="Model" value={modelName} onChangeText={setModelName} />
        <NativeSwitch
          label="Default Socratic Mode"
          subtitle="Enable guided hints & citations by default for new courses"
          value={socraticDefault}
          onValueChange={setSocraticDefault}
        />
        <AppButton
          label="Save AI Settings"
          loading={savingAi}
          onPress={handleSaveAi}
        />
      </EditorialCard>

      <EditorialCard style={{ gap: SPACING.sm }}>
        <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>
          Onboard Student or Faculty
        </Text>
        <View style={{ flexDirection: "row", gap: SPACING.sm }}>
          <View style={{ flex: 1 }}>
            <AppInput
              label="First Name"
              placeholder="Riya"
              value={newFirst}
              onChangeText={setNewFirst}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput
              label="Last Name"
              placeholder="Patel"
              value={newLast}
              onChangeText={setNewLast}
            />
          </View>
        </View>
        <AppInput
          label="Email"
          placeholder="riya@school.edu"
          autoCapitalize="none"
          value={newEmail}
          onChangeText={setNewEmail}
        />
        <View style={{ flexDirection: "row", gap: SPACING.sm }}>
          <AppButton
            label="Student"
            variant={newRole === "student" ? "primary" : "secondary"}
            onPress={() => setNewRole("student")}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Teacher"
            variant={newRole === "teacher" ? "primary" : "secondary"}
            onPress={() => setNewRole("teacher")}
            style={{ flex: 1 }}
          />
        </View>
        <AppButton
          label="Add Member"
          loading={addingUser}
          onPress={handleOnboardUser}
        />
      </EditorialCard>

      {(usersQuery.data?.users || []).map((u) => (
        <EditorialCard key={u.id} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text
              style={{ color: theme.text, fontWeight: "700", fontSize: 14 }}
            >
              {u.first_name} {u.last_name}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              {u.email}
            </Text>
          </View>
          <StatusBadge
            label={u.role}
            tone={u.role === "teacher" ? "terracotta" : "sage"}
          />
        </EditorialCard>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
});
