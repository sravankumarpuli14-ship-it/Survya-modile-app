/**
 * ContactListScreen.js  (with RingCentral integration)
 * ──────────────────────────────────────────────────────
 * Each contact card now has:
 *   • RC RingOut call button
 *   • Call history icon → bottom sheet modal
 *   • ActiveCallBar at the top during an active call
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Text } from 'react-native-paper';

import { AppIcon }          from '../../components/AppIcon';
import { ScreenScaffold }   from '../../components/ScreenScaffold';
import { SectionCard }      from '../../components/SectionCard';
import { CallButton }       from '../../components/CallButton';
import { ActiveCallBar }    from '../../components/ActiveCallBar';
import { CallLogItem }      from '../../components/CallLogItem';
import { apiClient }        from '../../services/apiClient';
import { campaignService }  from '../../services/campaignService';
import { getItem, storageKeys } from '../../services/storage';
import { useRingCentral, CallStatus } from '../../services/useRingCentral';


export function ContactListScreen({ route, navigation }) {
  const { campaignId, waveId, waveName } = route.params ?? {};

  const [contacts,   setContacts]   = useState([]);
  const [filtered,   setFiltered]   = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,      setError]      = useState(null);

  const [logContact,   setLogContact]   = useState(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [dialingPhone, setDialingPhone] = useState(null);

  const {
    callStatus, callError, myNumber,
    callLogs, logsLoading, isInCall,
    initiateCall, cancelCall, resetCall, loadCallLogs,
  } = useRingCentral();

  /* ── Fetch contacts ───────────────────────────────────────── */
  const fetchContacts = useCallback(async () => {
    try {
      setError(null);
      const loginId = await getItem(storageKeys.authLoginId);
      if (!loginId) throw new Error('No login ID found. Please log in again.');

      const url = `/field-ops/calling-list/?campaign_id=${campaignId}&wave_id=${waveId}&login_id=${loginId}`;
      const response = await apiClient.get(url);
      const payload  = response.data?.data ?? response.data ?? {};
      const rawList  =
        payload.contact_list ?? payload.contacts ?? payload.calling_list ??
        payload.results ?? (Array.isArray(payload) ? payload : []);

      setContacts(rawList);
      setFiltered(rawList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load contact list.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [campaignId, waveId]);

  useEffect(() => { void fetchContacts(); }, [fetchContacts]);

  /* ── Search ───────────────────────────────────────────────── */
  const handleSearch = useCallback((text) => {
    setSearchText(text);
    if (!text.trim()) { setFiltered(contacts); return; }
    const lower = text.toLowerCase();
    setFiltered(contacts.filter(item => {
      const name    = String(item.txt_contact_name ?? item.name       ?? '').toLowerCase();
      const phone   = String(item.txt_mobile_no    ?? item.phone      ?? '').toLowerCase();
      const address = String(item.txt_address      ?? item.address    ?? '').toLowerCase();
      const id      = String(item.id_contact       ?? item.contact_id ?? '').toLowerCase();
      const email   = String(item.txt_email_id     ?? item.email      ?? '').toLowerCase();
      return name.includes(lower) || phone.includes(lower) ||
             address.includes(lower) || id.includes(lower) || email.includes(lower);
    }));
  }, [contacts]);

  const handleRefresh = useCallback(() => { setRefreshing(true); void fetchContacts(); }, [fetchContacts]);

  /* ── Navigate to Survey ───────────────────────────────────── */
  const handleContactPress = useCallback(async (item) => {
    try {
      const initialRespondent = {
        name:         String(item.txt_contact_name ?? item.name        ?? ''),
        respondentId: String(item.id_contact       ?? item.contact_id  ?? ''),
        phone:        String(item.txt_mobile_no    ?? item.phone       ?? ''),
        email:        String(item.txt_email_id     ?? item.email       ?? ''),
        age:          String(item.num_age          ?? item.age         ?? ''),
        gender:       String(item.cod_gender       ?? item.gender      ?? ''),
      };
      const contactId = item.id_contact ?? item.contact_id ?? null;
      const campaign  = await campaignService.getCampaignById(campaignId);
      const proofBeforeSubmit =
        campaign?.proofBeforeSubmit === true ||
        String(campaign?.raw?.flg_proof_before_submit ?? '').toUpperCase() === 'Y';

      navigation.navigate('Survey', {
        campaignId,
        questionnaireId:   campaign?.questionnaireId ?? campaign?.questionnaire?.id ?? null,
        proofBeforeSubmit,
        waveId,
        campaignName:      waveName ?? campaign?.name ?? '',
        initialRespondent,
        contactId,
      });
    } catch (err) {
      console.error('[ContactListScreen] handleContactPress error:', err);
    }
  }, [campaignId, waveId, waveName, navigation]);

  /* ── RC: start call ───────────────────────────────────────── */
  const handleCallPress = useCallback(async (phoneNumber) => {
    setDialingPhone(phoneNumber);
    await initiateCall(phoneNumber);
  }, [initiateCall]);

  /* ── RC: show call logs ───────────────────────────────────── */
  const handleShowLogs = useCallback(async (item) => {
    const phone = item.txt_mobile_no ?? item.phone ?? '';
    setLogContact(item);
    setLogModalOpen(true);
    if (phone) await loadCallLogs(phone);
  }, [loadCallLogs]);

  useEffect(() => { if (!isInCall) setDialingPhone(null); }, [isInCall]);

  /* ── Render contact card ──────────────────────────────────── */
  const renderContact = useCallback(({ item, index }) => {
    const name    = item.txt_contact_name ?? item.name       ?? `Contact ${index + 1}`;
    const phone   = item.txt_mobile_no    ?? item.phone      ?? '—';
    const address = item.txt_address      ?? item.address    ?? '';
    const status  = item.status           ?? item.cod_status ?? '';
    const gender  = item.cod_gender       ?? item.gender     ?? '';
    const email   = item.txt_email_id     ?? item.email      ?? '';
    const hasPhone             = phone && phone !== '—';
    const thisPhoneIsDialing   = dialingPhone === phone && isInCall;
    const anotherCallActive    = isInCall && dialingPhone !== phone;

    return (
      <TouchableOpacity style={styles.contactCard} activeOpacity={0.75} onPress={() => handleContactPress(item)}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{String(name).charAt(0).toUpperCase()}</Text>
        </View>

        <View style={styles.contactInfo}>
          <View style={styles.nameRow}>
            <Text variant="titleSmall" style={styles.contactName} numberOfLines={1}>{name}</Text>
            {!!gender && <View style={styles.genderPill}><Text style={styles.genderText}>{gender}</Text></View>}
          </View>
          <View style={styles.metaRow}>
            <AppIcon name="phone-outline" size={13} color="#72614d" />
            <Text variant="bodySmall" style={styles.metaText}>{phone}</Text>
          </View>
          {!!email && (
            <View style={styles.metaRow}>
              <AppIcon name="email-outline" size={13} color="#72614d" />
              <Text variant="bodySmall" style={styles.metaText} numberOfLines={1}>{email}</Text>
            </View>
          )}
          {!!address && (
            <View style={styles.metaRow}>
              <AppIcon name="map-marker-outline" size={13} color="#72614d" />
              <Text variant="bodySmall" style={styles.metaText} numberOfLines={1}>{address}</Text>
            </View>
          )}
        </View>

        <View style={styles.rightCol}>
          {!!status && (
            <View style={styles.statusPill}><Text style={styles.statusText}>{status}</Text></View>
          )}
          <View style={styles.callActions}>
            {hasPhone && (
              <TouchableOpacity onPress={() => handleShowLogs(item)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.logBtn} activeOpacity={0.7}>
                <AppIcon name="history" size={16} color="#72614d" />
              </TouchableOpacity>
            )}
            {hasPhone && (
              <CallButton
                phoneNumber={phone}
                onPress={handleCallPress}
                isActive={thisPhoneIsDialing && callStatus === CallStatus.ACTIVE}
                isDialing={thisPhoneIsDialing && callStatus !== CallStatus.ACTIVE}
                disabled={anotherCallActive}
                size="md"
              />
            )}
            <AppIcon name="chevron-right" size={18} color="#a89880" />
          </View>
        </View>
      </TouchableOpacity>
    );
  }, [handleContactPress, handleCallPress, handleShowLogs, dialingPhone, isInCall, callStatus]);

  if (loading) {
    return (
      <ScreenScaffold title="Contact List" subtitle={waveName ?? 'Loading contacts…'}>
        <ActivityIndicator style={styles.loader} size="large" color="#c2822f" />
      </ScreenScaffold>
    );
  }

  if (error) {
    return (
      <ScreenScaffold title="Contact List" subtitle="Something went wrong">
        <SectionCard title="Error">
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchContacts}>
            <Text style={styles.retryText}>Try Again</Text>
          </TouchableOpacity>
        </SectionCard>
      </ScreenScaffold>
    );
  }

  const callingContactName = filtered.find(
    c => (c.txt_mobile_no ?? c.phone) === dialingPhone
  )?.txt_contact_name ?? dialingPhone;

  return (
    <ScreenScaffold title="Contact List" subtitle={waveName ? `Wave: ${waveName}` : 'Assigned contacts'}>

      {/* Active Call Banner */}
      {callStatus !== CallStatus.IDLE && (
        <ActiveCallBar
          status={callStatus}
          contactName={callingContactName}
          phoneNumber={dialingPhone}
          onHangUp={cancelCall}
          onDismiss={resetCall}
        />
      )}

      {/* Error toast */}
      {!!callError && (
        <View style={styles.errorToast}>
          <AppIcon name="alert-circle-outline" size={15} color="#b91c1c" />
          <Text style={styles.errorToastText}>{callError}</Text>
          <TouchableOpacity onPress={resetCall}><AppIcon name="close" size={15} color="#b91c1c" /></TouchableOpacity>
        </View>
      )}

      {/* RC number indicator */}
      {!!myNumber && (
        <View style={styles.myNumberBadge}>
          <AppIcon name="phone-check-outline" size={13} color="#1a7a3a" />
          <Text style={styles.myNumberText}>RC: {myNumber}</Text>
        </View>
      )}

      {/* Search bar */}
      <View style={styles.searchContainer}>
        <AppIcon name="magnify" size={20} color="#72614d" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, phone, email or address…"
          placeholderTextColor="#a89880"
          value={searchText}
          onChangeText={handleSearch}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
        {!!searchText && (
          <TouchableOpacity onPress={() => handleSearch('')} style={styles.clearBtn}>
            <AppIcon name="close-circle" size={18} color="#a89880" />
          </TouchableOpacity>
        )}
      </View>

      <Text variant="bodySmall" style={styles.resultCount}>
        {filtered.length} of {contacts.length} contact{contacts.length !== 1 ? 's' : ''}
      </Text>

      {filtered.length === 0 ? (
        <SectionCard title="No Contacts Found">
          <Text style={styles.emptyText}>
            {searchText ? `No contacts match "${searchText}".` : 'No contacts are assigned to this wave.'}
          </Text>
        </SectionCard>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, index) => String(item.id_contact ?? item.contact_id ?? index)}
          renderItem={renderContact}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          scrollEnabled={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        />
      )}

      {/* Call Log Modal */}
      <Modal visible={logModalOpen} transparent animationType="slide" onRequestClose={() => setLogModalOpen(false)}>
        <TouchableWithoutFeedback onPress={() => setLogModalOpen(false)}>
          <View style={styles.modalBackdrop} />
        </TouchableWithoutFeedback>
        <View style={styles.modalSheet}>
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppIcon name="history" size={20} color="#1d3557" />
              <Text style={styles.modalTitle}>
                Call History — {logContact?.txt_contact_name ?? logContact?.name ?? ''}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setLogModalOpen(false)}>
              <AppIcon name="close" size={22} color="#72614d" />
            </TouchableOpacity>
          </View>
          <View style={styles.modalDivider} />
          {logsLoading ? (
            <ActivityIndicator style={{ marginTop: 24 }} color="#c2822f" />
          ) : callLogs.length === 0 ? (
            <Text style={[styles.emptyText, { padding: 16 }]}>No call history found for this contact.</Text>
          ) : (
            <ScrollView style={styles.modalScroll} contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
              {callLogs.map((record, i) => <CallLogItem key={record.id ?? i} record={record} />)}
            </ScrollView>
          )}
        </View>
      </Modal>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 60 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#d9c8ab', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10, gap: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#2a2218', paddingVertical: 0 },
  clearBtn: { padding: 2 },
  resultCount: { color: '#72614d', marginBottom: 12, marginLeft: 4 },
  contactCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#d9c8ab', borderRadius: 10, backgroundColor: '#fffdf8', padding: 14 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#efe2c8', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700', color: '#8a5a1a' },
  contactInfo: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  contactName: { color: '#2a2218', fontWeight: '700', flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: '#72614d', flex: 1 },
  genderPill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 20, backgroundColor: '#e8f0fe', borderWidth: 1, borderColor: '#b8d0f8' },
  genderText: { fontSize: 10, fontWeight: '700', color: '#1d4ed8', letterSpacing: 0.3 },
  rightCol: { alignItems: 'center', gap: 8 },
  callActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f5ece0', alignItems: 'center', justifyContent: 'center' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: '#fef3e2', borderWidth: 1, borderColor: '#f0c97a' },
  statusText: { fontSize: 10, fontWeight: '700', color: '#a06010', letterSpacing: 0.4 },
  separator: { height: 10 },
  myNumberBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e8f5e9', borderWidth: 1, borderColor: '#a8d5b5', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start', marginBottom: 10 },
  myNumberText: { fontSize: 11, fontWeight: '600', color: '#1a7a3a' },
  errorToast: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff1f1', borderWidth: 1, borderColor: '#fca5a5', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  errorToastText: { flex: 1, fontSize: 12, color: '#b91c1c' },
  errorText: { color: '#b91c1c', marginBottom: 12 },
  retryBtn: { alignSelf: 'flex-start', backgroundColor: '#1d3557', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyText: { color: '#72614d' },
  modalBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fffdf8', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingBottom: 36, maxHeight: '70%', shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 16 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d9c8ab', alignSelf: 'center', marginTop: 12, marginBottom: 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 15, fontWeight: '700', color: '#1d3557' },
  modalDivider: { height: 1, backgroundColor: '#e8d9bc', marginBottom: 12 },
  modalScroll: { flexGrow: 0 },
});
