import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { ActivityIndicator, Button, Text, TextInput } from 'react-native-paper';

import { AppIcon } from '../../components/AppIcon';
import { LoadingState } from '../../components/LoadingState';
import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { authService } from '../../services/authService';
import { reportService } from '../../services/reportService';
import { surveyService } from '../../services/surveyService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setUser, signOut } from '../../store/slices/authSlice';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';

function formatRole(role) {
  return String(role ?? '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

function getInitials(name) {
  return String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('') || 'SU';
}

function capitalize(name) {
  return String(name ?? '')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

export function ProfileScreen() {
  const dispatch         = useAppDispatch();
  const user             = useAppSelector(state => state.auth.session?.user);
  const loginId          = useAppSelector(state => state.auth.session?.loginId ?? user?.loginId);
  const campaigns        = useAppSelector(state => state.campaigns.items);
  const pendingSyncCount = useAppSelector(state => state.survey.pendingSyncCount);

  const [draftCount, setDraftCount]           = useState(0);
  const [responseSummary, setResponseSummary] = useState({ pending: 0, approved: 0, loading: false });
  const [editVisible, setEditVisible]         = useState(false);
  const [saving, setSaving]                   = useState(false);
  const [form, setForm]                       = useState({ fname: '', mname: '', lname: '', phone: '' });

  const openEdit = () => {
    setForm({
      fname: user?.fname ?? user?.name?.split(' ')[0] ?? '',
      mname: user?.mname ?? '',
      lname: user?.lname ?? user?.name?.split(' ')[1] ?? '',
      phone: user?.phone ?? '',
    });
    setEditVisible(true);
  };

  const handleChange = (field) => (value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!form.fname.trim()) {
      Alert.alert('Validation', 'First name is required.');
      return;
    }
    setSaving(true);
    try {
      const updatedUser = await authService.updateProfile(loginId, {
        txt_user_fname:        form.fname,
        txt_user_mname:        form.mname,
        txt_user_lname:        form.lname,
        txt_user_mobile_phone: form.phone,
      });
      dispatch(setUser(updatedUser));
      setEditVisible(false);
      Alert.alert('Success', 'Profile updated successfully.');
    } catch (error) {
      Alert.alert('Failed', error.message);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!user) return;

    if (user.role === 'ENUMERATOR') {
      void dispatch(refreshPendingSyncCount());
      void surveyService.getAllDrafts().then(drafts => setDraftCount(drafts.length));
      return;
    }

    let active = true;
    setResponseSummary(current => ({ ...current, loading: true }));

    void reportService
      .getReviewResponses()
      .then(responses => {
        if (!active) return;
        setResponseSummary({
          pending:  responses.filter(item => item.status === 'PENDING').length,
          approved: responses.filter(item => item.status === 'APPROVED').length,
          loading:  false,
        });
      })
      .catch(() => {
        if (!active) return;
        setResponseSummary({ pending: 0, approved: 0, loading: false });
      });

    return () => { active = false; };
  }, [dispatch, user]);

  const roleLabel = useMemo(() => formatRole(user?.role), [user?.role]);
  const initials  = useMemo(() => getInitials(user?.name), [user?.name]);

  const summaryCards = useMemo(() => {
    if (!user) return [];
    if (user.role === 'ENUMERATOR') {
      return [
        { label: 'Assigned Campaigns', value: campaigns.length },
        { label: 'Draft Surveys',       value: draftCount },
        { label: 'Pending Sync',        value: pendingSyncCount },
      ];
    }
    if (user.role === 'SUPERVISOR') {
      return [
        { label: 'Campaigns',       value: campaigns.length },
        { label: 'Pending Reviews', value: responseSummary.pending },
        { label: 'Approved',        value: responseSummary.approved },
      ];
    }
    return [
      { label: 'Active Campaigns',  value: campaigns.filter(item => item.status === 'IN_PROGRESS').length },
      { label: 'Pending Responses', value: campaigns.reduce((sum, item) => sum + item.pendingResponses, 0) },
      { label: 'Campaign Total',    value: campaigns.length },
    ];
  }, [campaigns, draftCount, pendingSyncCount, responseSummary.approved, responseSummary.pending, user]);

  return (
    <ScreenScaffold title="Profile" subtitle="Account details and current workload">

      <SectionCard
        title="User Account"
        action={
          <TouchableOpacity onPress={openEdit} style={styles.editButton} activeOpacity={0.8}>
            <AppIcon name="pencil-outline" size={16} color="#1d3557" />
          </TouchableOpacity>
        }
      >
        <View style={styles.identityRow}>
          <View style={styles.avatar}>
            <Text variant="headlineSmall" style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.identityCopy}>
            <Text variant="headlineSmall" style={styles.name}>{capitalize(user?.name) || 'Survey User'}</Text>
            <Text variant="bodyMedium"    style={styles.role}>{roleLabel}</Text>
          </View>
        </View>

        <View style={styles.detailList}>
          {[
            { icon: 'badge-account-outline', label: 'Login ID',    value: user?.loginId     || 'Not available' },
            { icon: 'email-outline',          label: 'Email',       value: user?.email       || 'Not available' },
            { icon: 'phone-outline',          label: 'Phone',       value: user?.phone       || 'Not available' },
            { icon: 'briefcase-outline',      label: 'Designation', value: user?.designation || 'Not available' },
            { icon: 'domain',                 label: 'Department',  value: user?.department  || 'Not available' },
          ].map(item => (
            <View key={item.label} style={styles.detailRow}>
              <View style={styles.detailIconWrap}>
                <AppIcon name={item.icon} size={18} color="#163c74" />
              </View>
              <View style={styles.detailCopy}>
                <Text variant="labelSmall" style={styles.detailLabel}>{item.label}</Text>
                <Text variant="bodyMedium" style={styles.detailValue}>{item.value}</Text>
              </View>
            </View>
          ))}
        </View>
      </SectionCard>

      <SectionCard title="Current Summary" subtitle="A quick snapshot of what needs attention right now">
        {responseSummary.loading && user?.role !== 'ENUMERATOR' ? (
          <LoadingState variant="inline" label="Updating summary..." />
        ) : (
          <View style={styles.metricRow}>
            {summaryCards.map(item => (
              <MetricCard key={item.label} label={item.label} value={item.value} />
            ))}
          </View>
        )}
      </SectionCard>

      <Button mode="contained" icon="logout" onPress={() => void dispatch(signOut())}>
        Sign Out
      </Button>

      {/* ── Edit Profile Modal ── */}
      <Modal
        visible={editVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>

            <View style={styles.modalHeader}>
              <Text variant="titleMedium" style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)} style={styles.closeButton} activeOpacity={0.8}>
                <AppIcon name="close" size={18} color="#1d3557" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalDivider} />

            <TextInput
              label="First Name"
              value={form.fname}
              onChangeText={handleChange('fname')}
              mode="outlined"
              style={styles.input}
              outlineColor="#d8c6a8"
              activeOutlineColor="#c2822f"
            />
            <TextInput
              label="Middle Name"
              value={form.mname}
              onChangeText={handleChange('mname')}
              mode="outlined"
              style={styles.input}
              outlineColor="#d8c6a8"
              activeOutlineColor="#c2822f"
            />
            <TextInput
              label="Last Name"
              value={form.lname}
              onChangeText={handleChange('lname')}
              mode="outlined"
              style={styles.input}
              outlineColor="#d8c6a8"
              activeOutlineColor="#c2822f"
            />
            <TextInput
              label="Phone Number"
              value={form.phone}
              onChangeText={handleChange('phone')}
              mode="outlined"
              keyboardType="phone-pad"
              style={styles.input}
              outlineColor="#d8c6a8"
              activeOutlineColor="#c2822f"
            />

            <View style={styles.modalActions}>
              <Button
                mode="outlined"
                style={styles.cancelButton}
                onPress={() => setEditVisible(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                mode="contained"
                style={styles.saveButton}
                contentStyle={styles.saveButtonContent}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? <ActivityIndicator size={16} color="#fff" /> : 'Save'}
              </Button>
            </View>

          </View>
        </View>
      </Modal>

    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 64, height: 64, borderRadius: 18,
    backgroundColor: '#163c74', alignItems: 'center', justifyContent: 'center',
  },
  avatarText:   { color: '#f7fbff', fontWeight: '900' },
  identityCopy: { flex: 1, gap: 1 },
  name:         { color: '#142033', fontWeight: '900' },
  role:         { color: '#637284', fontWeight: '700' },
  editButton: {
    width: 30, height: 30, borderRadius: 8,
    borderWidth: 1, borderColor: '#d8c6a8',
    backgroundColor: '#fff6e9',
    alignItems: 'center', justifyContent: 'center',
  },
  detailList: { gap: 10 },
  detailRow: {
    flexDirection: 'row', gap: 12, alignItems: 'center',
    borderWidth: 1, borderColor: '#e0e7ef', borderRadius: 14,
    backgroundColor: '#f9fbfe', padding: 10,
  },
  detailIconWrap: {
    width: 34, height: 34, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#eef5fb',
  },
  detailCopy:  { flex: 1, gap: 2 },
  detailLabel: { color: '#637284', fontWeight: '800', letterSpacing: 0.45 },
  detailValue: { color: '#142033', fontWeight: '700' },
  metricRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#fffaf0',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 14,
    paddingBottom: 34,
  },
  modalHeader:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle:   { color: '#2a2218', fontWeight: '800' },
  modalDivider: { height: 1, backgroundColor: '#e8d9b8' },
  closeButton: {
    width: 30, height: 30, borderRadius: 8,
    borderWidth: 1, borderColor: '#d8c6a8',
    backgroundColor: '#fff6e9',
    alignItems: 'center', justifyContent: 'center',
  },
  input:             { backgroundColor: '#fffaf0' },
  modalActions:      { flexDirection: 'row', gap: 10 },
  cancelButton:      { flex: 1, borderRadius: 24, borderColor: '#d8c6a8' },
  saveButton:        { flex: 1, borderRadius: 24 },
  saveButtonContent: { paddingVertical: 4 },
});