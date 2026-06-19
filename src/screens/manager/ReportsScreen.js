import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { LoadingState } from '../../components/LoadingState';
import { MetricCard } from '../../components/MetricCard';
import { ScreenScaffold } from '../../components/ScreenScaffold';
import { SectionCard } from '../../components/SectionCard';
import { REPORTING_VARIANT_TYPES, reportService } from '../../services/reportService';
import { useAppSelector } from '../../store/hooks';

const REPORT_TABS = [
  { key: 'summary', label: 'Summary' },
  { key: 'survey-wise', label: 'Survey Wise' },
  { key: 'question-wise', label: 'Question Wise' },
  { key: 'detailed-response', label: 'Detailed' },
];

function formatValue(value) {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  return String(value);
}

function ReportRows({ rows, emptyText }) {
  if (!rows.length) {
    return (
      <Text variant="bodyMedium" style={styles.emptyCopy}>
        {emptyText}
      </Text>
    );
  }

  return (
    <View style={styles.reportRows}>
      {rows.map((row, index) => (
        <View key={`${row.title}-${index}`} style={styles.reportRow}>
          <View style={styles.reportRowHeader}>
            <Text variant="titleSmall" style={styles.reportRowTitle}>
              {row.title}
            </Text>
            {row.subtitle ? (
              <Text variant="bodySmall" style={styles.reportRowSubtitle}>
                {row.subtitle}
              </Text>
            ) : null}
          </View>
          <View style={styles.reportFields}>
            {row.fields.map(field => (
              <View key={`${row.title}-${field.key}`} style={styles.reportField}>
                <Text variant="labelSmall" style={styles.reportFieldLabel}>
                  {field.label}
                </Text>
                <Text variant="bodySmall" style={styles.reportFieldValue}>
                  {formatValue(field.value)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function ReportsScreen() {
  const user = useAppSelector(state => state.auth.session?.user);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');
  const [variantType, setVariantType] = useState('detailed-response');
  const [variantRows, setVariantRows] = useState([]);

  const loadDashboard = async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    try {
      const dashboard = await reportService.getSummaryReport(user);
      setReport(dashboard);
    } catch {
      setReport({
        metrics: [],
        summary: {},
        surveyWise: [],
        questionWise: [],
        variantRows: [],
        enumeratorPerformance: [],
        source: 'empty',
      });
    } finally {
      setLoading(false);
    }
  };

  const refreshActiveVariant = async nextVariantType => {
    const variantKey = nextVariantType || variantType;
    setRefreshing(true);
    try {
      const response = await reportService.getVariantReport(variantKey, { pageSize: 12 });
      setVariantRows(
        response.items.map(item => ({
          title: String(item.title || item.name || item.label || 'Variant row'),
          subtitle: String(item.status || item.type || item.code || ''),
          fields: Object.entries(item)
            .filter(([key]) => !['title', 'name', 'label', 'status', 'type', 'code'].includes(key))
            .slice(0, 6)
            .map(([key, value]) => ({
              key,
              label: key.replace(/[_-]+/g, ' '),
              value
            }))
        }))
      );
    } catch {
      setVariantRows([]);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [user]);

  useEffect(() => {
    if (activeTab === 'detailed-response') {
      void refreshActiveVariant(variantType);
    }
  }, [activeTab, variantType]);

  const summaryMetrics = useMemo(() => report?.metrics || [], [report]);
  const surveyRows = useMemo(() => report?.surveyWise || [], [report]);
  const questionRows = useMemo(() => report?.questionWise || [], [report]);
  const detailRows = useMemo(
    () => (variantRows.length ? variantRows : report?.variantRows || []),
    [report, variantRows]
  );

  if (loading && !report) {
    return (
      <LoadingState
        label="Loading reports..."
        subtitle="Preparing summary, survey-wise, question-wise, and detailed reports."
      />
    );
  }

  return (
    <ScreenScaffold title="Reports" subtitle="Angular-style reporting from the live API">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || loading}
            onRefresh={() => {
              void loadDashboard();
              if (activeTab === 'detailed-response') {
                void refreshActiveVariant();
              }
            }}
          />
        }
      >
        <SectionCard
          title="Report Navigator"
          subtitle="Switch between the same reporting families exposed by the Angular app."
        >
          <View style={styles.tabRow}>
            {REPORT_TABS.map(tab => (
              <Button
                key={tab.key}
                mode={activeTab === tab.key ? 'contained' : 'outlined'}
                compact
                onPress={() => setActiveTab(tab.key)}
                style={styles.tabButton}
              >
                {tab.label}
              </Button>
            ))}
          </View>

          {activeTab === 'detailed-response' ? (
            <View style={styles.variantRow}>
              {REPORTING_VARIANT_TYPES.slice(0, 6).map(type => (
                <Button
                  key={type}
                  mode={variantType === type ? 'contained-tonal' : 'text'}
                  compact
                  onPress={() => setVariantType(type)}
                  style={styles.variantButton}
                >
                  {type.replace(/-/g, ' ')}
                </Button>
              ))}
            </View>
          ) : null}
        </SectionCard>

        {activeTab === 'summary' ? (
          <>
            <View style={styles.metricRow}>
              {summaryMetrics.map(metric => (
                <MetricCard key={metric.key || metric.label} label={metric.label} value={metric.value} />
              ))}
            </View>

            <SectionCard
              title="Survey-wise Snapshot"
              subtitle="Latest campaign-level rollups from the reporting API."
            >
              <ReportRows
                rows={surveyRows}
                emptyText="Survey-wise report data is not available yet."
              />
            </SectionCard>

            <SectionCard
              title="Question-wise Snapshot"
              subtitle="Top question-level records from the reporting API."
            >
              <ReportRows
                rows={questionRows}
                emptyText="Question-wise report data is not available yet."
              />
            </SectionCard>
          </>
        ) : null}

        {activeTab === 'survey-wise' ? (
          <SectionCard
            title="Survey-wise Report"
            subtitle="Live survey report rows from `/reporting/survey-wise`."
          >
            <ReportRows
              rows={surveyRows}
              emptyText="Survey-wise report rows are not available yet."
            />
          </SectionCard>
        ) : null}

        {activeTab === 'question-wise' ? (
          <SectionCard
            title="Question-wise Report"
            subtitle="Live question report rows from `/reporting/question-wise`."
          >
            <ReportRows
              rows={questionRows}
              emptyText="Question-wise report rows are not available yet."
            />
          </SectionCard>
        ) : null}

        {activeTab === 'detailed-response' ? (
          <SectionCard
            title="Variant Report"
            subtitle={`Live rows from /reporting/variant for ${variantType}.`}
          >
            <ReportRows
              rows={detailRows}
              emptyText="Variant report rows are not available yet."
            />
          </SectionCard>
        ) : null}
      </ScrollView>
    </ScreenScaffold>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1
  },
  content: {
    gap: 14,
    paddingBottom: 20
  },
  metricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  tabButton: {
    borderRadius: 10
  },
  variantRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  variantButton: {
    borderRadius: 10
  },
  reportRows: {
    gap: 10
  },
  reportRow: {
    borderWidth: 1,
    borderColor: '#dbc7a4',
    backgroundColor: '#fffaf0',
    borderRadius: 10,
    padding: 12,
    gap: 10
  },
  reportRowHeader: {
    gap: 2
  },
  reportRowTitle: {
    color: '#1d3557',
    fontWeight: '800'
  },
  reportRowSubtitle: {
    color: '#776451'
  },
  reportFields: {
    gap: 8
  },
  reportField: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e6d8bf',
    paddingTop: 8
  },
  reportFieldLabel: {
    color: '#7d6b55',
    textTransform: 'capitalize'
  },
  reportFieldValue: {
    color: '#2a2218'
  },
  emptyCopy: {
    color: '#6b6457'
  }
});
