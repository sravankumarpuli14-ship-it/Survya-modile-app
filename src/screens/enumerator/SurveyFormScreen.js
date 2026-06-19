import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';

import { AppIcon }        from '../../components/AppIcon';
import { ScreenScaffold } from '../../components/ScreenScaffold';

const defaultRespondent = {
  name:        '',
  respondentId: '',
  phone:       '',
  email:       '',
  age:         '',
  gender:      '',
};

/* ─── screen ──────────────────────────────────────────────── */
export function SurveyFormScreen({ route, navigation }) {
  const {
    campaignId,
    questionnaireId  = null,
    proofBeforeSubmit = false,
    waveId           = null,
    campaignName     = '',
    contactId        = null,
  } = route.params;

  const [respondent, setRespondent] = useState(defaultRespondent);

  const handleChange = (field, value) =>
    setRespondent(prev => ({ ...prev, [field]: value }));

  const handleStartSurvey = () => {
    navigation.navigate('Survey', {
      campaignId,
      questionnaireId,
      proofBeforeSubmit,
      waveId,
      campaignName,
      contactId,
      initialRespondent: respondent,
    });
  };

  return (
    <ScreenScaffold
      title="Respondent Details"
      subtitle="Fill in the details before starting the survey"
      action={
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8 }}>
          <AppIcon name="arrow-left" size={26} color="#1d3557" />
        </TouchableOpacity>
      }
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Form card ── */}
        <View style={styles.card}>
          <View style={styles.orangeBar} />
          <Text style={styles.cardTitle}>Before You Start</Text>
          <Text style={styles.cardSubtitle}>
            Enter the respondent's information to begin the survey.
          </Text>

          <View style={styles.formGrid}>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                mode="outlined"
                value={respondent.name}
                onChangeText={v => handleChange('name', v)}
                placeholder="Respondent name"
                outlineColor="#d9c8ab"
                activeOutlineColor="#1d3557"
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>ID</Text>
              <TextInput
                mode="outlined"
                value={respondent.respondentId}
                onChangeText={v => handleChange('respondentId', v)}
                placeholder="Unique ID"
                outlineColor="#d9c8ab"
                activeOutlineColor="#1d3557"
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Phone</Text>
              <TextInput
                mode="outlined"
                value={respondent.phone}
                onChangeText={v => handleChange('phone', v)}
                placeholder="Phone number"
                keyboardType="phone-pad"
                outlineColor="#d9c8ab"
                activeOutlineColor="#1d3557"
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                mode="outlined"
                value={respondent.email}
                onChangeText={v => handleChange('email', v)}
                placeholder="Email address"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                outlineColor="#d9c8ab"
                activeOutlineColor="#1d3557"
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Age</Text>
              <TextInput
                mode="outlined"
                value={respondent.age}
                onChangeText={v => handleChange('age', v)}
                placeholder="Age in years"
                keyboardType="numeric"
                outlineColor="#d9c8ab"
                activeOutlineColor="#1d3557"
              />
            </View>

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Gender</Text>
              <View style={styles.genderRow}>
                {[
                  { label: 'N/A',    value: '' },
                  { label: 'Female', value: 'F' },
                  { label: 'Male',   value: 'M' },
                  { label: 'Other',  value: 'O' },
                ].map(opt => {
                  const selected = respondent.gender === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.label}
                      activeOpacity={0.8}
                      onPress={() => handleChange('gender', opt.value)}
                      style={[styles.genderBtn, selected && styles.genderBtnActive]}
                    >
                      <Text style={[styles.genderBtnText, selected && styles.genderBtnTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

          </View>
        </View>
      </ScrollView>

      {/* ── Bottom button ── */}
      <View style={styles.bottomBar}>
        <Button
          mode="contained"
          onPress={handleStartSurvey}
          contentStyle={styles.startBtnContent}
          buttonColor="#1d3557"
          labelStyle={styles.startBtnLabel}
        >
          Start Survey
        </Button>
      </View>

    </ScreenScaffold>
  );
}

/* ─── styles ─────────────────────────────────────────────── */
const styles = StyleSheet.create({
  scroll: { paddingBottom: 24, gap: 12 },

  card: {
    backgroundColor: '#fffdf8',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e8d9bc',
    padding: 16,
    gap: 12,
  },

  orangeBar: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#c2822f',
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2a2218',
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#72614d',
    lineHeight: 18,
    marginTop: -4,
  },

  formGrid: { gap: 14 },

  formField: { gap: 4 },

  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4a3820',
    marginBottom: 2,
  },

  genderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  genderBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#d9c8ab',
    backgroundColor: '#f5ece0',
  },
  genderBtnActive: {
    backgroundColor: '#1d3557',
    borderColor: '#1d3557',
  },
  genderBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4a3820',
  },
  genderBtnTextActive: {
    color: '#fff',
  },

  bottomBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#e8d9bc',
    backgroundColor: '#fffdf8',
  },
  startBtnContent: {
    height: 48,
  },
  startBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
