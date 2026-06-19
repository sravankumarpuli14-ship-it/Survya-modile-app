import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { TouchableOpacity } from 'react-native';
import { AppIcon } from '../../components/AppIcon';

export function SurveyCompleteScreen({ navigation, route }) {
  return (
    <ScreenScaffold title="Survey Completed" subtitle="Response saved and ready to sync">
      <SectionCard title="Thank you" subtitle={`Campaign ${route.params.campaignName}`}>
        <Text variant="bodyMedium" style={styles.copy}>
          The survey response has been saved. If connectivity is available it has already synced, otherwise it will be sent automatically later.
        </Text>
        <View style={styles.actions}>
      <TouchableOpacity
  onPress={() =>
    navigation.navigate('EnumeratorTabs', { screen: 'EnumeratorDashboard' })
  }
  style={{ padding: 8 }}
>
  <AppIcon name="arrow-left" size={26} color="#1d3557" />
</TouchableOpacity>
        </View>
      </SectionCard>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  copy: {
    color: '#475569'
  },
  actions: {
    flexDirection: 'row',
    gap: 12
  }
});
