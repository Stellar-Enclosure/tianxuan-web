import {
  PageState,
  WorkspaceEllipsisText,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Card, Col, Collapse, Row, Skeleton, Space, Statistic, Typography } from 'antd'
import type { ReactNode } from 'react'
import type {
  AgentObservationBreakdown,
  AgentObservationSummary,
} from '../../api/agentObservationApi'
import type { ObservationTranslate } from '../../i18n/agentObservationMessages'
import { formatCost, formatCount, formatDuration } from './agentObservationPresentation'

interface Props {
  summary?: AgentObservationSummary
  loading: boolean
  error: unknown
  onRetry: () => void
  locale: string
  t: ObservationTranslate
}

function Metric({ title, value, children }: {
  title: string
  value: string
  children: ReactNode
}) {
  return (
    <Col xs={12} sm={8} xl={4}>
      <Statistic
        title={title}
        value={value}
        styles={{ content: { fontSize: 23, lineHeight: '32px' } }}
      />
      <Space orientation="vertical" size={2} style={{ width: '100%' }}>
        {children}
      </Space>
    </Col>
  )
}

function MetricLine({ label, value, danger = false }: {
  label: string
  value: string
  danger?: boolean
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
      <Typography.Text type="secondary">{label}</Typography.Text>
      <Typography.Text strong type={danger ? 'danger' : undefined}>{value}</Typography.Text>
    </div>
  )
}

function BreakdownTable({ title, records, locale, t }: {
  title: string
  records: AgentObservationBreakdown[]
  locale: string
  t: ObservationTranslate
}) {
  const columns: WorkspaceTableColumn<AgentObservationBreakdown>[] = [
    {
      title: t('name'),
      dataIndex: 'name',
      key: 'name',
      width: 200,
      fieldType: 'text',
      render: (name: string) => <WorkspaceEllipsisText value={name} />,
    },
    {
      title: t('count'),
      dataIndex: 'calls',
      key: 'calls',
      width: 90,
      fieldType: 'number',
      align: 'right',
      render: (value: number) => formatCount(value, locale),
    },
    {
      title: t('failedCalls'),
      dataIndex: 'failedCalls',
      key: 'failedCalls',
      width: 100,
      align: 'right',
      fieldType: 'number',
      render: (value: number) => <Typography.Text type={value > 0 ? 'danger' : undefined}>{formatCount(value, locale)}</Typography.Text>,
    },
    {
      title: t('tokens'),
      dataIndex: 'totalTokens',
      key: 'totalTokens',
      width: 110,
      fieldType: 'number',
      align: 'right',
      render: (value: number) => formatCount(value, locale),
    },
    {
      title: t('duration'),
      dataIndex: 'durationMs',
      key: 'durationMs',
      width: 115,
      fieldType: 'number',
      align: 'right',
      render: (value?: number | null) => formatDuration(value),
    },
  ]
  return (
    <section aria-label={title}>
      <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>{title}</Typography.Text>
      <div style={{ height: 225, minWidth: 0 }}>
        <WorkspaceTable<AgentObservationBreakdown>
          rowKey="name"
          dataSource={records}
          columns={columns}
          locale={{ emptyText: t('noBreakdown') }}
          selectable={false}
          showRowNumber={false}
          size="small"
          scrollCacheKey={title}
        />
      </div>
    </section>
  )
}

export function AgentObservationOverview({ summary, loading, error, onRetry, locale, t }: Props) {
  return (
    <Card size="small" styles={{ body: { padding: '12px 16px 4px' } }}>
      <PageState
        loading={loading}
        error={error}
        empty={false}
        onRetry={onRetry}
        skeleton={<Skeleton active title={false} paragraph={{ rows: 2, width: ['100%', '85%'] }} />}
      >
        {summary && (
          <>
            <Row gutter={[20, 12]}>
              <Metric title={t('totalRuns')} value={formatCount(summary.totalRuns, locale)}>
                <MetricLine label={t('activeUsers')} value={formatCount(summary.activeUsers, locale)} />
                <MetricLine label={t('runningRuns')} value={formatCount(summary.runningRuns, locale)} />
              </Metric>
              <Metric title={t('completedRuns')} value={formatCount(summary.completedRuns, locale)}>
                <MetricLine label={t('failedRuns')} value={formatCount(summary.failedRuns, locale)} danger={summary.failedRuns > 0} />
                <MetricLine label={t('cancelledRuns')} value={formatCount(summary.cancelledRuns, locale)} />
              </Metric>
              <Metric title={t('modelCalls')} value={formatCount(summary.modelCalls, locale)}>
                <MetricLine label={t('toolCalls')} value={formatCount(summary.toolCalls, locale)} />
                <MetricLine
                  label={t('failedCalls')}
                  value={formatCount(summary.failedCalls, locale)}
                  danger={summary.failedCalls > 0}
                />
                <MetricLine
                  label={t('avgSteps')}
                  value={summary.avgSteps != null ? summary.avgSteps.toFixed(1) : '—'}
                />
              </Metric>
              <Metric title={t('tokens')} value={formatCount(summary.totalTokens, locale)}>
                <MetricLine label={t('inputTokens')} value={formatCount(summary.inputTokens, locale)} />
                <MetricLine label={t('outputTokens')} value={formatCount(summary.outputTokens, locale)} />
                <MetricLine label={t('cost')} value={formatCost(summary.costUsd, locale)} />
              </Metric>
              <Metric title={t('averageDuration')} value={formatDuration(summary.avgDurationMs)}>
                <MetricLine label={t('p95Duration')} value={formatDuration(summary.p95DurationMs)} />
                <MetricLine label={t('p95Ttft')} value={formatDuration(summary.p95TtftMs)} />
              </Metric>
              <Metric
                title={t('securityAndBreaker')}
                value={formatCount((summary.guardBlockedCalls ?? 0) + (summary.circuitBreakerTrips ?? 0), locale)}
              >
                <MetricLine
                  label={t('circuitBreakerTrips')}
                  value={formatCount(summary.circuitBreakerTrips ?? 0, locale)}
                  danger={(summary.circuitBreakerTrips ?? 0) > 0}
                />
                <MetricLine
                  label={t('qualityFeedback')}
                  value={`👍 ${formatCount(summary.positiveFeedbacks ?? 0, locale)} / 👎 ${formatCount(summary.negativeFeedbacks ?? 0, locale)}`}
                />
              </Metric>
            </Row>
            <Collapse
              ghost
              size="small"
              items={[
                {
                  key: 'breakdowns',
                  label: t('overviewBreakdown'),
                  children: (
                    <Row gutter={[16, 16]}>
                      <Col xs={24} xl={8}>
                        <BreakdownTable title={t('modelBreakdown')} records={summary.models} t={t} locale={locale} />
                      </Col>
                      <Col xs={24} xl={8}>
                        <BreakdownTable title={t('toolBreakdown')} records={summary.tools} t={t} locale={locale} />
                      </Col>
                      <Col xs={24} xl={8}>
                        <BreakdownTable title={t('guardBreakdown')} records={summary.guards ?? []} t={t} locale={locale} />
                      </Col>
                    </Row>
                  ),
                },
              ]}
            />
          </>
        )}
      </PageState>
    </Card>
  )
}
