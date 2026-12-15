import {
  CopyOutlined,
  DownloadOutlined,
  FileSearchOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Drawer,
  Input,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  message,
} from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { k8sApi, type K8sPodSnapshot } from '../api/k8sApi'
import { logsApi } from '../api/logsApi'
import { formatLocalTime } from '../lib/format'

export interface PodLogDrawerProps {
  readonly open: boolean
  readonly pod: K8sPodSnapshot | null
  readonly initialContainer?: string
  readonly onClose: () => void
}

type PodLogSourceMode = 'K8S_LIVE' | 'LOKI_ARCHIVE'

export function PodLogDrawer({ open, pod, initialContainer, onClose }: PodLogDrawerProps) {
  const navigate = useNavigate()
  const [messageApi, contextHolder] = message.useMessage()
  const containerOptions = useMemo(() => {
    if (!pod) return []
    const main = (pod.containers ?? []).map((c) => ({
      label: `${c.name} (${c.state})`,
      value: c.name,
    }))
    const inits = (pod.initContainers ?? []).map((c) => ({
      label: `[Init] ${c.name} (${c.state})`,
      value: c.name,
    }))
    return [...main, ...inits]
  }, [pod])

  const [sourceMode, setSourceMode] = useState<PodLogSourceMode>('K8S_LIVE')
  const [selectedContainer, setSelectedContainer] = useState<string>('')
  const [tailLines, setTailLines] = useState<number>(300)
  const [sinceSeconds, setSinceSeconds] = useState<number>(0)
  const [lokiLookbackMinutes, setLokiLookbackMinutes] = useState<number>(360)
  const [timestamps, setTimestamps] = useState<boolean>(true)
  const [keyword, setKeyword] = useState<string>('')
  const [autoFollow, setAutoFollow] = useState<boolean>(false)

  const effectiveContainer = useMemo(() => {
    if (!pod) return ''
    if (selectedContainer && containerOptions.some((o) => o.value === selectedContainer)) {
      return selectedContainer
    }
    if (initialContainer && containerOptions.some((o) => o.value === initialContainer)) {
      return initialContainer
    }
    return pod.containers?.[0]?.name ?? pod.initContainers?.[0]?.name ?? ''
  }, [containerOptions, initialContainer, pod, selectedContainer])

  const k8sLogQuery = useQuery({
    enabled: open && pod !== null && sourceMode === 'K8S_LIVE',
    queryKey: [
      'tianxuan',
      'k8s-pod-logs',
      pod?.namespace,
      pod?.name,
      effectiveContainer,
      tailLines,
      sinceSeconds,
      timestamps,
    ],
    queryFn: ({ signal }) =>
      k8sApi.getPodLogs(
        pod!.namespace,
        pod!.name,
        {
          container: effectiveContainer || undefined,
          tailLines,
          sinceSeconds: sinceSeconds > 0 ? sinceSeconds : undefined,
          timestamps,
        },
        signal,
      ),
    refetchInterval: open && pod !== null && sourceMode === 'K8S_LIVE' && autoFollow ? 5_000 : false,
  })

  const lokiLogQuery = useQuery({
    enabled: open && pod !== null && sourceMode === 'LOKI_ARCHIVE',
    queryKey: [
      'tianxuan',
      'loki-pod-archive-logs',
      pod?.namespace,
      pod?.name,
      effectiveContainer,
      tailLines,
      lokiLookbackMinutes,
      keyword,
    ],
    queryFn: ({ signal }) =>
      logsApi.queryLogs(
        {
          category: 'PODS',
          namespace: pod!.namespace,
          pod: pod!.name,
          container: effectiveContainer || undefined,
          lookbackMinutes: lokiLookbackMinutes,
          limit: Math.min(tailLines, 1000),
          keyword: keyword.trim() || undefined,
          direction: 'FORWARD',
        },
        signal,
      ),
    refetchInterval:
      open && pod !== null && sourceMode === 'LOKI_ARCHIVE' && autoFollow ? 5_000 : false,
  })

  const filteredContent = useMemo(() => {
    if (sourceMode === 'LOKI_ARCHIVE') {
      const entries = lokiLogQuery.data?.entries ?? []
      const formatted = entries
        .map((e) => (timestamps ? `${e.timestamp} [${e.level}] ${e.rawLine}` : e.rawLine))
        .join('\n')
      return {
        text: formatted,
        matchedLines: entries.length,
        totalLines: lokiLogQuery.data?.windowTotalCount ?? entries.length,
      }
    }
    const raw = k8sLogQuery.data?.content ?? ''
    if (!keyword.trim()) {
      const lines = raw ? raw.split('\n') : []
      return { text: raw, matchedLines: lines.length, totalLines: lines.length }
    }
    const lower = keyword.trim().toLowerCase()
    const allLines = raw.split('\n')
    const matched = allLines.filter((line) => line.toLowerCase().includes(lower))
    return {
      text: matched.join('\n'),
      matchedLines: matched.length,
      totalLines: allLines.length,
    }
  }, [
    k8sLogQuery.data?.content,
    keyword,
    lokiLogQuery.data?.entries,
    lokiLogQuery.data?.windowTotalCount,
    sourceMode,
    timestamps,
  ])

  const activeFetching =
    sourceMode === 'K8S_LIVE' ? k8sLogQuery.isFetching : lokiLogQuery.isFetching
  const activeLoading =
    sourceMode === 'K8S_LIVE' ? k8sLogQuery.isLoading : lokiLogQuery.isLoading
  const activeError = sourceMode === 'K8S_LIVE' ? k8sLogQuery.error : lokiLogQuery.error

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(filteredContent.text)
      messageApi.success('已复制日志内容到剪贴板')
    } catch {
      messageApi.warning('浏览器限制剪贴板访问，请手动选中复制')
    }
  }

  const handleDownload = () => {
    if (!pod) return
    const blob = new Blob([filteredContent.text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${pod.namespace}_${pod.name}_${effectiveContainer || 'default'}_${sourceMode.toLowerCase()}.log`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleOpenInLogsCenter = () => {
    if (!pod) return
    const qs = new URLSearchParams({
      category: 'PODS',
      namespace: pod.namespace,
      pod: pod.name,
    })
    if (effectiveContainer) {
      qs.set('container', effectiveContainer)
    }
    onClose()
    void navigate(`/logs?${qs.toString()}`)
  }

  return (
    <Drawer
      open={open}
      onClose={() => {
        setAutoFollow(false)
        setSelectedContainer('')
        onClose()
      }}
      title={pod ? `容器日志诊断 · ${pod.namespace} / ${pod.name}` : '容器日志诊断'}
      size={980}
      extra={
        <Space>
          <Button
            size="small"
            icon={<FileSearchOutlined />}
            onClick={handleOpenInLogsCenter}
          >
            日志中心深度检索
          </Button>
          <Space size={4}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              5s 跟随刷新
            </Typography.Text>
            <Switch size="small" checked={autoFollow} onChange={setAutoFollow} />
          </Space>
          <Button size="small" icon={<CopyOutlined />} onClick={() => void handleCopy()}>
            复制
          </Button>
          <Button size="small" icon={<DownloadOutlined />} onClick={handleDownload}>
            下载 .log
          </Button>
          <Button
            size="small"
            type="primary"
            icon={<ReloadOutlined />}
            loading={activeFetching}
            onClick={() =>
              void (sourceMode === 'K8S_LIVE' ? k8sLogQuery.refetch() : lokiLogQuery.refetch())
            }
          >
            刷新
          </Button>
        </Space>
      }
    >
      {contextHolder}
      <div style={{ marginBottom: 12 }}>
        <Segmented<PodLogSourceMode>
          value={sourceMode}
          onChange={setSourceMode}
          options={[
            { label: '实时容器流 (K8s API)', value: 'K8S_LIVE' },
            { label: '历史持久化归档 (Grafana Loki · 含重启前记录)', value: 'LOKI_ARCHIVE' },
          ]}
        />
      </div>

      <Space wrap style={{ marginBottom: 12 }}>
        <Space size={4}>
          <Typography.Text type="secondary">容器:</Typography.Text>
          <Select
            style={{ minWidth: 200 }}
            value={effectiveContainer || undefined}
            options={containerOptions}
            onChange={setSelectedContainer}
          />
        </Space>
        <Space size={4}>
          <Typography.Text type="secondary">行数上限:</Typography.Text>
          <Select
            style={{ width: 110 }}
            value={tailLines}
            onChange={setTailLines}
            options={[
              { label: '100 行', value: 100 },
              { label: '300 行', value: 300 },
              { label: '500 行', value: 500 },
              { label: '1000 行', value: 1000 },
            ]}
          />
        </Space>
        {sourceMode === 'K8S_LIVE' ? (
          <Space size={4}>
            <Typography.Text type="secondary">时间窗口:</Typography.Text>
            <Select
              style={{ width: 125 }}
              value={sinceSeconds}
              onChange={setSinceSeconds}
              options={[
                { label: '不限时间', value: 0 },
                { label: '最近 5 分钟', value: 300 },
                { label: '最近 15 分钟', value: 900 },
                { label: '最近 1 小时', value: 3600 },
                { label: '最近 6 小时', value: 21600 },
              ]}
            />
          </Space>
        ) : (
          <Space size={4}>
            <Typography.Text type="secondary">归档回溯:</Typography.Text>
            <Select
              style={{ width: 130 }}
              value={lokiLookbackMinutes}
              onChange={setLokiLookbackMinutes}
              options={[
                { label: '最近 1 小时', value: 60 },
                { label: '最近 6 小时', value: 360 },
                { label: '最近 24 小时', value: 1440 },
                { label: '最近 7 天', value: 10080 },
                { label: '最近 14 天', value: 20160 },
              ]}
            />
          </Space>
        )}
        <Space size={4}>
          <Typography.Text type="secondary">时间戳:</Typography.Text>
          <Switch size="small" checked={timestamps} onChange={setTimestamps} />
        </Space>
        <Input.Search
          allowClear
          style={{ width: 220 }}
          placeholder="关键字过滤日志行..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </Space>

      <div style={{ marginBottom: 8 }}>
        <Space wrap size={8}>
          {pod?.nodeName && <Tag>节点: {pod.nodeName}</Tag>}
          {pod?.podIp && <Tag>Pod IP: {pod.podIp}</Tag>}
          <Tag color={sourceMode === 'LOKI_ARCHIVE' ? 'purple' : 'blue'}>
            {sourceMode === 'LOKI_ARCHIVE' ? 'Loki 归档命中' : '实时匹配行'}:{' '}
            {filteredContent.matchedLines} / {filteredContent.totalLines}
          </Tag>
          {sourceMode === 'K8S_LIVE' && k8sLogQuery.data?.fetchedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              抓取时间: {formatLocalTime(k8sLogQuery.data.fetchedAt)}
            </Typography.Text>
          )}
          {sourceMode === 'K8S_LIVE' && k8sLogQuery.data?.truncated && (
            <Tag color="warning">已达单次安全上限 (512 KiB)，仅展示尾部片段</Tag>
          )}
        </Space>
      </div>

      {activeError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title={sourceMode === 'K8S_LIVE' ? '读取实时容器日志失败' : '读取 Loki 历史归档日志失败'}
          description={activeError.message}
        />
      )}

      <pre
        style={{
          margin: 0,
          padding: 14,
          borderRadius: 8,
          background: '#0f172a',
          color: '#e2e8f0',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontSize: 12,
          lineHeight: 1.55,
          maxHeight: 'calc(100vh - 285px)',
          minHeight: 360,
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {filteredContent.text ||
          (activeLoading
            ? sourceMode === 'K8S_LIVE'
              ? '正在从 Kubernetes API 拉取容器日志...'
              : '正在从 Grafana Loki 检索持久化归档日志...'
            : '（暂无匹配日志输出）')}
      </pre>
    </Drawer>
  )
}
