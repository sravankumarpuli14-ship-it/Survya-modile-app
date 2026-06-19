import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';

import { AppIcon }         from '../../components/AppIcon';
import { ScreenScaffold }  from '../../components/ScreenScaffold';
import { campaignService } from '../../services/campaignService';
import { surveyService }   from '../../services/surveyService';
import { useAppDispatch }  from '../../store/hooks';
import { refreshPendingSyncCount } from '../../store/slices/surveySlice';
function StatusBadge({ status }) {
  const label = String(status ?? 'PENDING').toUpperCase();
  const colors = {
    PENDING:     { text: '#a06010' },
    IN_PROGRESS: { text: '#2e7d32' },
    COMPLETED:   { text: '#1565c0' },
    ACTIVE:      { text: '#2e7d32' },
    NOT_STARTED: { text: '#880e4f' },
  };
  const c = colors[label] ?? colors.PENDING;
  return <Text style={[styles.badgeText, { color: c.text }]}>{label}</Text>;
}

function WaveStatusBadge({ status }) {
  const label = String(status ?? 'NOT_STARTED')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  return <Text style={styles.waveStatusText}>{label}</Text>;
}

function MetricBox({ label, value }) {
  return (
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value ?? 0}</Text>
    </View>
  );
}

/** Plain (non-tappable) tag */
function Tag({ icon, label }) {
  return (
    <View style={styles.tag}>
      <AppIcon name={icon} size={14} color="#72614d" />
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

function TapTag({ icon, label, onPress }) {
  return (
    <TouchableOpacity style={[styles.tag, styles.tapTag]} onPress={onPress} activeOpacity={0.7}>
      <AppIcon name={icon} size={14} color="#1d3557" />
      <Text style={[styles.tagText, { color: '#1d3557' }]}>{label}</Text>
      <AppIcon name="chevron-right" size={13} color="#1d3557" />
    </TouchableOpacity>
  );
}

function OrangeBar() {
  return <View style={styles.orangeBar} />;
}

function InfoModal({ visible, title, icon, onClose, children }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalBackdrop} />
      </TouchableWithoutFeedback>

      {/* bottom sheet */}
      <View style={styles.modalSheet}>
        {/* handle bar */}
        <View style={styles.modalHandle} />

        {/* header */}
        <View style={styles.modalHeader}>
          <View style={styles.modalHeaderLeft}>
            <AppIcon name={icon} size={20} color="#1d3557" />
            <Text style={styles.modalTitle}>{title}</Text>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <AppIcon name="close" size={22} color="#72614d" />
          </TouchableOpacity>
        </View>

        <View style={styles.modalDivider} />

        <ScrollView
          style={styles.modalScroll}
          contentContainerStyle={styles.modalScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}



function extractWaveQuestionnaireId(wave) {
  const candidates = [
    wave?.questionnaire_id,
    wave?.id_questionnaire,
    wave?.fk_questionnaire,
    wave?.fk_id_questionnaire,
    wave?.survey_id,
  ];
  const found = candidates.find(v => v !== null && v !== undefined && v !== '');
  return found != null ? String(found) : null;
}

function WaveCard({ wave, campaign, navigation, waveDrafts }) {
  const waveId        = wave?.id_campaign_wave ?? null;
  const waveKey       = String(waveId ?? '');
  const hasDraft      = waveKey ? (waveDrafts[waveKey] ?? false) : false;

  const waveName      = wave?.wave_name  ?? 'Wave';
  const waveTarget    = wave?.target     ?? 0;
  const waveResponses = wave?.responses  ?? 0;
  const waveDone      = wave?.completed  ?? 0;
  const waveToday     = wave?.today      ?? 0;
  const waveStatus    = wave?.pressure   ?? 'NOT_STARTED';
  const contactListId = Number(wave?.contact_list_id ?? 0);


  const questionnaireId   = extractWaveQuestionnaireId(wave) ?? campaign?.questionnaireId ?? null;
  const questionnaireName = wave?.questionnaire_name ?? wave?.survey_name ?? null;
  const contactListName   = wave?.contact_list_name  ?? wave?.list_name   ?? null;


  const waveQuestionnaireId = questionnaireId;

  const startDate   = wave?.dat_wave_start ?? null;
  const endDate     = wave?.dat_wave_end   ?? null;
  const waveDateStr =
    startDate || endDate
      ? [startDate, endDate].filter(Boolean).join(' - ')
      : null;

  const isPublicSurvey  = campaign?.isPublicSurvey ?? false;
  const showContactList = !isPublicSurvey && contactListId > 0;

  const handleContactListPress = () => {
    navigation.navigate('ContactList', {
      campaignId: wave?.id_campaign ?? campaign?.id,
      waveId,
      waveName,
    });
  };

  const handleSurveyPress = () => {
    const proofBeforeSubmit =
      campaign?.proofBeforeSubmit === true ||
      String(campaign?.raw?.flg_proof_before_submit ?? '').toUpperCase() === 'Y';

    navigation.navigate('Survey', {
      campaignId:      campaign?.id,
      questionnaireId: waveQuestionnaireId,
      proofBeforeSubmit,
      waveId,
      campaignName: campaign?.name ?? '',
      resumeDraft:  hasDraft,
    });
  };

  return (
    <View style={styles.waveCard}>

      <View style={styles.waveCardHeader}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={styles.waveCardTitle}>{waveName}</Text>
          {!!waveDateStr && (
            <Text style={styles.waveCardDate}>{waveDateStr}</Text>
          )}

          {/* ── Questionnaire & Contact List meta fields ── */}
          {(!!questionnaireId || !!questionnaireName || !!contactListName) && (
            <View style={styles.waveMetaBlock}>

              {/* Questionnaire row */}
              {(!!questionnaireId || !!questionnaireName) && (
                <View style={styles.waveMetaItem}>
                  <AppIcon name="clipboard-list-outline" size={12} color="#72614d" />
                  <Text style={styles.waveMetaText} numberOfLines={1}>
                    {questionnaireName && questionnaireId
                      ? `${questionnaireName}  •  #${questionnaireId}`
                      : questionnaireName
                        ? questionnaireName
                        : `Questionnaire #${questionnaireId}`}
                  </Text>
                </View>
              )}

              {/* Contact List row */}
              {!!contactListName && (
                <View style={styles.waveMetaItem}>
                  <AppIcon name="account-multiple-outline" size={12} color="#72614d" />
                  <Text style={styles.waveMetaText} numberOfLines={1}>
                    {contactListName}
                  </Text>
                </View>
              )}

            </View>
          )}
      

        </View>
        <WaveStatusBadge status={waveStatus} />
      </View>

      {/* ── metrics ── */}
      <View style={styles.metricsGrid}>
        <MetricBox label="TARGET"    value={waveTarget} />
        <MetricBox label="RESPONSES" value={waveResponses} />
        <MetricBox label="COMPLETED" value={waveDone} />
        <MetricBox label="TODAY"     value={waveToday} />
      </View>

      {/* ── divider + action button ── */}
      <View style={styles.waveDivider} />

      {showContactList ? (
        <TouchableOpacity style={styles.waveBtn} onPress={handleContactListPress} activeOpacity={0.8}>
          <AppIcon name="account-multiple-outline" size={16} color="#fff" />
          <Text style={styles.waveBtnText}>Open Contacts</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={[styles.waveBtn, hasDraft && styles.waveBtnResume]}
          onPress={handleSurveyPress}
          activeOpacity={0.8}
        >
          <AppIcon name={hasDraft ? 'pencil-outline' : 'play-circle-outline'} size={16} color="#fff" />
          <Text style={styles.waveBtnText}>
            {hasDraft ? 'Resume Survey' : 'Start Survey'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*  Main screen                                                */
/* ─────────────────────────────────────────────────────────── */

export function CampaignDetailsScreens({ route, navigation }) {
  const { campaignId } = route.params;

  const dispatch = useAppDispatch();

  const [loading, setLoading]             = useState(true);
  const [refreshing, setRefreshing]       = useState(false);
  const [campaign, setCampaign]           = useState(null);
  const [waveDrafts, setWaveDrafts]         = useState({});   // waveId → true
  const [draftCount, setDraftCount]         = useState(0);
  const [membersVisible, setMembersVisible] = useState(false);
  const [scriptsVisible, setScriptsVisible] = useState(false);

  const loadDraft = useCallback(async () => {
    // Use getDraft(campaignId) — fetches the single draft for THIS campaign only
    const draft = await surveyService.getDraft(campaignId);
    if (draft) {
      // Mark whichever wave owns the draft (fall back to campaignId key)
      const key = String(draft.waveId ?? draft.campaignId ?? '');
      setWaveDrafts(key ? { [key]: true } : {});
      setDraftCount(1);
    } else {
      setWaveDrafts({});
      setDraftCount(0);
    }
  }, [campaignId]);

  const fetchData = useCallback(async () => {
    const [campaignData] = await Promise.all([
      campaignService.getCampaignById(campaignId),
      loadDraft(),
    ]);
    setCampaign(campaignData);
    dispatch(refreshPendingSyncCount());
  }, [campaignId, dispatch, loadDraft]);

  const loadData = useCallback(async () => {
    try { await fetchData(); }
    catch (error) { Alert.alert('Failed to load', error instanceof Error ? error.message : 'Unknown error'); }
    finally { setLoading(false); }
  }, [fetchData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await fetchData(); }
    catch (error) { Alert.alert('Failed to refresh', error instanceof Error ? error.message : 'Unknown error'); }
    finally { setRefreshing(false); }
  }, [fetchData]);

  useEffect(() => { void loadData(); }, [loadData]);

  /* derived */
  const raw     = campaign?.raw ?? {};
  const waves   = Array.isArray(raw.assigned_waves) ? raw.assigned_waves : [];
  const members = Array.isArray(raw.members)        ? raw.members        : [];
  const scripts = Array.isArray(raw.scripts)        ? raw.scripts        : [];

  const completed     = campaign?.completedResponses ?? 0;
  const pending       = campaign?.pendingResponses   ?? 0;
  const target        = campaign?.targetResponses    ?? 0;
  const totalAssigned = campaign?.raw?.total_assigned_surveys ?? 0;

  const campaignDateStr =
    campaign?.startDate || campaign?.endDate
      ? [campaign.startDate, campaign.endDate].filter(Boolean).join(' - ')
      : null;

  /* loading */
  if (loading) {
    return (
      <ScreenScaffold
        title="Campaign Details"
        subtitle="Loading..."
        backAction={
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 8 }}>
            <AppIcon name="arrow-left" size={24} color="#1d3557" />
          </TouchableOpacity>
        }
      >
        <ActivityIndicator style={styles.loader} color="#c2822f" size="large" />
      </ScreenScaffold>
    );
  }

  if (!campaign) {
    return (
      <ScreenScaffold title="Campaign Details">
        <View style={styles.card}>
          <Text style={styles.emptyText}>Campaign could not be loaded.</Text>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold
      title="Campaign Details"
      subtitle="Your assigned campaign and progress"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#c2822f']} tintColor="#c2822f" />
      }
    >

      {/* ── Campaign Info ── */}
      <View style={styles.card}>
        <OrangeBar />
        <View style={styles.cardHeaderRow}>
          <View style={styles.cardHeaderLeft}>
            <Text style={styles.cardTitle}>{campaign.name}</Text>
            {!!campaignDateStr && <Text style={styles.cardSubtitle}>{campaignDateStr}</Text>}
          </View>
          <StatusBadge status={campaign.status} />
        </View>

        <Text style={styles.descText}>
          {campaign.description || 'No description available.'}
        </Text>

        {/* Tags row — waves is plain; members & scripts are tappable */}
        <View style={styles.tagRow}>
          <Tag     icon="waves"                 label={`${waves.length} wave(s)`} />
          <TapTag  icon="account-group-outline" label={`${members.length} member(s)`} onPress={() => setMembersVisible(true)} />
          <TapTag  icon="script-text-outline"   label={`${scripts.length} script(s)`} onPress={() => setScriptsVisible(true)} />
        </View>
        <View style={styles.tagRow}>
          <Tag icon="target" label={`Target ${target}`} />
        </View>
      </View>

      {/* ── Execution Snapshot ── */}
      <View style={styles.card}>
        <OrangeBar />
        <Text style={styles.sectionTitle}>Execution Snapshot</Text>
        <Text style={styles.sectionSubtitle}>
          {waves.length} wave(s), {members.length} member(s), {scripts.length} script(s)
        </Text>
        <View style={styles.metricsGrid}>
          <MetricBox label="TOTAL"         value={totalAssigned} />
          <MetricBox label="COMPLETED"     value={completed} />
          <MetricBox label="PENDING"       value={pending} />
          <MetricBox label="DRAFT Surveys" value={draftCount} />
        </View>
      </View>

      {/* ── Assigned Waves ── */}
      <View style={styles.card}>
        <OrangeBar />
        <Text style={styles.sectionTitle}>Assigned Waves</Text>
        <Text style={styles.sectionSubtitle}>{waves.length} active wave(s)</Text>

        {waves.length > 0 ? (
          waves.map((wave, index) => (
            <WaveCard
              key={wave?.id_campaign_wave ?? index}
              wave={wave}
              campaign={campaign}
              navigation={navigation}
              waveDrafts={waveDrafts}
            />
          ))
        ) : (
          <Text style={styles.emptyText}>No waves assigned.</Text>
        )}
      </View>


      {/* ── Members Modal ── */}
      <InfoModal
        visible={membersVisible}
        title={`Members (${members.length})`}
        icon="account-group-outline"
        onClose={() => setMembersVisible(false)}
      >
        {members.length > 0 ? (
          members.map((m, i) => {
            const name =
              m.txt_user_fname
                ? [m.txt_user_fname, m.txt_user_lname].filter(Boolean).join(' ')
                : m.name ?? m.login_id ?? `Member ${i + 1}`;
            const role     = m.cod_user_role ?? m.role ?? 'Enumerator';
            const capacity = m.num_capacity  ?? m.capacity ?? 0;
            return (
              <View key={i} style={styles.popupRow}>
                {/* avatar circle */}
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>
                    {name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.popupRowTitle}>{name}</Text>
                  <Text style={styles.popupRowSub}>{role}</Text>
                </View>
                <View style={styles.capacityBadge}>
                  <Text style={styles.capacityBadgeText}>Cap {capacity}</Text>
                </View>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>No members assigned.</Text>
        )}
      </InfoModal>

      {/* ── Scripts Modal ── */}
      <InfoModal
        visible={scriptsVisible}
        title={`Scripts (${scripts.length})`}
        icon="script-text-outline"
        onClose={() => setScriptsVisible(false)}
      >
        {scripts.length > 0 ? (
          scripts.map((s, i) => {
            const name = s.name ?? s.script_name ?? `Script ${i + 1}`;
            return (
              <View key={i} style={styles.popupRow}>
                <View style={[styles.avatarCircle, { backgroundColor: '#e8f0fe' }]}>
                  <AppIcon name="file-document-outline" size={18} color="#1d3557" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.popupRowTitle}>{name}</Text>
                  {!!s.description && (
                    <Text style={styles.popupRowSub}>{s.description}</Text>
                  )}
                </View>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>No scripts assigned.</Text>
        )}
      </InfoModal>

    </ScreenScaffold>
  );
}


const styles = StyleSheet.create({
  loader: { marginTop: 60 },

  card: {
    backgroundColor: '#fffdf8',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e8d9bc',
    padding: 16,
    gap: 10,
  },

  orangeBar: {
    width: 36,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#005DAA',
    marginBottom: 2,
  },

  cardHeaderRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardHeaderLeft: { flex: 1, marginRight: 10 },
  cardTitle:      { fontSize: 16, fontWeight: '700', color: '#2a2218' },
  cardSubtitle:   { fontSize: 12, color: '#72614d', marginTop: 2 },
  badgeText:      { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  descText:       { fontSize: 13, color: '#72614d', lineHeight: 18 },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  /* plain tag */
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#f5ece0',
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagText: { fontSize: 12, color: '#4a3820', fontWeight: '600' },

  /* tappable tag — slightly different border so user knows it's clickable */
  tapTag: {
    backgroundColor: '#eaf0fb',
    borderColor: '#b6c8e8',
  },

  sectionTitle:    { fontSize: 15, fontWeight: '700', color: '#2a2218' },
  sectionSubtitle: { fontSize: 12, color: '#72614d', marginTop: -4 },

  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  metricBox: {
    flex: 1,
    minWidth: '40%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e8d9bc',
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  metricLabel: { fontSize: 10, fontWeight: '600', color: '#a89880', letterSpacing: 0.5 },
  metricValue: { fontSize: 22, fontWeight: '700', color: '#2a2218' },

  /* wave card */
  waveCard: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e8d9bc',
    borderRadius: 12,
    padding: 14,
    gap: 12,
    marginTop: 4,
  },
  waveCardHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  waveCardTitle:   { fontSize: 14, fontWeight: '700', color: '#2a2218' },
  waveCardDate:    { fontSize: 11, color: '#72614d', marginTop: 2 },
  waveStatusText:  { fontSize: 11, fontWeight: '700', color: '#2c5fbc' },
  waveDivider:     { height: 1, backgroundColor: '#f0e6d3', marginTop: 2 },

  /* ── wave meta block (questionnaire + contact list) ── */
  waveMetaBlock: {
    marginTop: 6,
    gap: 4,
  },
  waveMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  waveMetaText: {
    fontSize: 11,
    color: '#72614d',
    flexShrink: 1,
    fontWeight: '500',
  },
  /* ──────────────────────────────────────────────────── */

  waveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1d3557',
    borderRadius: 24,
    paddingVertical: 13,
  },
  waveBtnResume: { backgroundColor: '#c2822f' },
  waveBtnText:   { fontSize: 13, fontWeight: '700', color: '#fff' },

  modalBackdrop: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  modalSheet: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    backgroundColor: '#fffdf8',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingBottom: 36,
    maxHeight: '75%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 16,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d9c8ab',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle:      { fontSize: 16, fontWeight: '700', color: '#1d3557' },
  modalDivider:    { height: 1, backgroundColor: '#e8d9bc', marginBottom: 12 },
  modalScroll:     { flexGrow: 0 },
  modalScrollContent: { gap: 4, paddingBottom: 8 },

  /* popup rows */
  popupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0e6d3',
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e8f5e9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText:      { fontSize: 15, fontWeight: '800', color: '#2e7d32' },
  popupRowTitle:   { fontSize: 13, fontWeight: '700', color: '#2a2218' },
  popupRowSub:     { fontSize: 11, color: '#72614d', marginTop: 2 },
  capacityBadge: {
    backgroundColor: '#f5ece0',
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  capacityBadgeText: { fontSize: 11, fontWeight: '700', color: '#72614d' },

  emptyText: { fontSize: 13, color: '#72614d' },
  backBtn: {
    marginTop: 8,
    backgroundColor: '#1d3557',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignSelf: 'flex-start',
  },
  backBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});