import { CopyOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Drawer, Input, Select, Space, Switch, Tag, Typography, message } from 'antd'
import { useMemo, useState } from 'react'
import { k8sApi, type K8sPodSnapshot } from '../api/k8sApi'
import { formatLocalTime } from '../lib/format'

export interface PodLogDrawerProps {
  readonly open: boolean
  readonly pod: K8sPodSnapshot | null
  readonly initialContainer?: string
  readonly onClose: () => void
}

export function PodLogDrawer({ open, pod, initialContainer, onClose }: PodLogDrawerProps) {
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

  const [selectedContainer, setSelectedContainer] = useState<string>('')
  const [tailLines, setTailLines] = useState<number>(300)
  const [sinceSeconds, setSinceSeconds] = useState<number>(0)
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

  const logQuery = useQuery({
    enabled: open && pod !== null,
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
    refetchInterval: open && pod !== null && autoFollow ? 5_000 : false,
  })

  const filteredContent = useMemo(() => {
    const raw = logQuery.data?.content ?? ''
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
  }, [keyword, logQuery.data?.content])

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
    link.download = `${pod.namespace}_${pod.name}_${effectiveContainer || 'default'}.log`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Drawer
      open={open}
      onClose={() => {
        setAutoFollow(false)
        setSelectedContainer('')
        onClose()
      }}
      title={pod ? `实时容器日志 · ${pod.namespace} / ${pod.name}` : '实时容器日志'}
      size={960}
      extra={
        <Space>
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
            loading={logQuery.isFetching}
            onClick={() => void logQuery.refetch()}
          >
            刷新
          </Button>
        </Space>
      }
    >
      {contextHolder}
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
          <Typography.Text type="secondary">尾部行数:</Typography.Text>
          <Select
            style={{ width: 110 }}
            value={tailLines}
            onChange={setTailLines}
            options={[
              { label: '100 行', value: 100 },
              { label: '300 行', value: 300 },
              { label: '500 行', value: 500 },
              { label: '1000 行', value: 1000 },
              { label: '2000 行', value: 2000 },
            ]}
          />
        </Space>
        <Space size={4}>
          <Typography.Text type="secondary">时间窗口:</Typography.Text>
          <Select
            style={{ width: 120 }}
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
          <Tag color="blue">
            匹配行: {filteredContent.matchedLines} / {filteredContent.totalLines}
          </Tag>
          {logQuery.data?.fetchedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              抓取时间: {formatLocalTime(logQuery.data.fetchedAt)}
            </Typography.Text>
          )}
          {logQuery.data?.truncated && (
            <Tag color="warning">已达单次安全上限 (512 KiB)，仅展示尾部片段</Tag>
          )}
        </Space>
      </div>

      {logQuery.error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title="读取容器日志失败"
          description={logQuery.error.message}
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
          maxHeight: 'calc(100vh - 250px)',
          minHeight: 360,
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {filteredContent.text ||
          (logQuery.isLoading ? '正在从 Kubernetes API 拉取容器日志...' : '（暂无匹配日志输出）')}
      </pre>
    </Drawer>
  )
}
