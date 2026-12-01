import React from 'react';
import { ScreenContainer, SectionHeading } from '@ui/Primitives';
import { ProfileAppearanceSection } from '@components/settings/ProfileAppearanceSection';

export default function MemberSettingsScreen() {
  return (
    <ScreenContainer>
      <SectionHeading
        title="Settings"
        subtitle="Manage your profile, appearance, and account session."
      />
      <ProfileAppearanceSection />
    </ScreenContainer>
  );
}
